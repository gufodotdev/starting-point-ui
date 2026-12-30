// A form that asks one question at a time. Answers are the browser's own form
// controls, so the form submits like any other. Moving on needs an answer, or a
// skip for a question without data-sp-required, and submitting goes back to the
// first question that has neither.

import { define } from "./define";
import type { SpInstance } from "./define";
import type { ClassWrite } from "./utils";
import {
  classWrites,
  ensureId,
  isComposing,
  isOn,
  oldClasses,
  rememberState,
  setClasses,
  setInputValue,
  wantedState,
} from "./utils";

type Answer = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Mark = "skipped" | "invalid";
type Marks = { now: Record<Mark, boolean>; byApp: Record<Mark, boolean> };

const ITEM = ".questionnaire-item";
const NOT_ANSWERS = ["hidden", "button", "submit", "reset", "image"];
const LINE_INPUTS = ["text", "email", "password", "search", "tel", "url"];

const isChoice = (el: Element): el is HTMLInputElement =>
  el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox");
const isRadio = (el: Element) => isChoice(el) && el.type === "radio";
const isTyped = (el: Element) =>
  (el.matches("input, textarea, select") && !isChoice(el) && !NOT_ANSWERS.includes((el as HTMLInputElement).type)) ||
  (el as HTMLElement).isContentEditable;
const isFilled = (answer: Answer) => (isChoice(answer) ? answer.checked : answer.value.trim() !== "");

function setToken(el: Element, attr: string, token: string, on: boolean): void {
  const tokens = new Set((el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean));
  if (on === tokens.has(token)) return;
  if (on) tokens.add(token);
  else tokens.delete(token);
  if (tokens.size) el.setAttribute(attr, [...tokens].join(" "));
  else el.removeAttribute(attr);
}

export const Questionnaire = define({
  name: "questionnaire",
  selector: ".questionnaire",

  init(this: SpInstance) {
    this._described = new WeakSet<HTMLElement>();
    this._marked = new WeakMap<HTMLElement, Marks>();

    this._observer = new MutationObserver((records) => this._sync(records));
    this._observer.observe(this.el, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ["class", "disabled", "data-sp-required", "data-sp-shortcuts"],
    });
    this._sync();
    this._initial = this._current;

    this.on(this.el, "click", (e) => {
      const button = (e.target as Element).closest("button");
      // The second click of a double click is not meant for the question it leads to.
      const again = (e as MouseEvent).detail > 1;
      if (button?.matches(".questionnaire-previous")) this.prev();
      else if (button?.matches(".questionnaire-next")) {
        if (!again || this._given(this._current).length) this.next();
      } else if (button?.matches(".questionnaire-skip")) {
        if (!again) this.skip();
      } else if (button?.matches(".questionnaire-submit") && again) e.preventDefault();
      // Before the browser's own check, which can't point at a hidden question.
      else if (button?.type === "submit" && !button.formNoValidate && !e.defaultPrevented && !this._check()) e.preventDefault();
    });
    for (const type of ["input", "change"]) {
      this.on(this.el, type, (e) => this._answered(e.target as Element));
    }
    this.on(this.el, "keydown", (e) => this._onKeydown(e as KeyboardEvent));
    this.on(this.el, "formdata", (e) => this._dropUnused((e as FormDataEvent).formData));
    // Before the app's own listeners, which only get to see a complete form.
    this.on(this.el, "submit", (e) => this._onSubmit(e as SubmitEvent), { capture: true });
    this.on(this.el, "reset", (e) => {
      setTimeout(() => {
        if (e.defaultPrevented || !this.el.isConnected) return;
        for (const item of this._items()) this._clear(item);
        this.to(this._initial?.isConnected ? this._initial : 0, this.el.contains(document.activeElement));
      });
    });
  },

  destroy(this: SpInstance) {
    (this._observer as MutationObserver | undefined)?.disconnect();
  },

  methods: {
    // A disabled question is left out, like the browser leaves out its fields.
    _items(this: SpInstance): HTMLFieldSetElement[] {
      return [...this.el.querySelectorAll<HTMLFieldSetElement>(ITEM)].filter((item) => !item.disabled);
    },

    _answers(item: HTMLElement): Answer[] {
      return [...item.querySelectorAll<Answer>("input, textarea, select")].filter(
        (el) => !el.matches(":disabled") && !NOT_ANSWERS.includes(el.type),
      );
    },

    // A text field is one of the answers when it has the name of the choices. Next
    // to radio buttons it then only counts while none is checked. One with a name
    // of its own, like a note, is only an answer when there are no choices.
    _given(this: SpInstance, item: HTMLElement): Answer[] {
      const answers: Answer[] = this._answers(item);
      const choices = answers.filter(isChoice);
      return answers.filter((answer) => {
        if (!isFilled(answer)) return false;
        if (isChoice(answer) || !choices.length) return true;
        const named = choices.filter((choice) => choice.name === answer.name);
        return named.length > 0 && !named.some((choice) => isRadio(choice) && choice.checked);
      });
    },

    // An optional question asks for a skip, unless the form has no button for it.
    _isDone(this: SpInstance, item: HTMLElement): boolean {
      if (this._given(item).length) return true;
      if (isOn(item, "data-sp-required")) return false;
      return this._marks(item).now.skipped || !this.el.querySelector(".questionnaire-skip");
    },

    _validate(this: SpInstance, item: HTMLElement): boolean {
      const done = this._isDone(item);
      this._mark(item, !done);
      return done && !this._refused(item);
    },

    // The field that the browser would refuse, on a form without novalidate.
    _refused(this: SpInstance, item: HTMLElement): Answer | undefined {
      if ((this.el as HTMLFormElement).noValidate || !this._isDone(item)) return undefined;
      return (this._answers(item) as Answer[]).find((answer) => !answer.validity.valid);
    },

    _marks(this: SpInstance, item: HTMLElement): Marks {
      let marks: Marks | undefined = this._marked.get(item);
      if (!marks) {
        const authored = { skipped: item.classList.contains("skipped"), invalid: item.classList.contains("invalid") };
        marks = { now: authored, byApp: { ...authored } };
        this._marked.set(item, marks);
      }
      return marks;
    },

    _mark(this: SpInstance, item: HTMLElement, invalid: boolean, skipped = this._marks(item).now.skipped): void {
      Object.assign(this._marks(item).now, { invalid, skipped });
      setClasses(item, { invalid, skipped });
      this._describe(item);
    },

    // A framework that binds `active` writes the whole attribute, without the
    // marks set since. An app can only take away one that it had written itself.
    _keepMarks(this: SpInstance, item: HTMLElement, writes: ClassWrite[]): void {
      const { now, byApp }: Marks = this._marks(item);
      for (const mark of ["skipped", "invalid"] as const) {
        let wanted: boolean | undefined;
        for (const { before, after, own } of writes) {
          const has = after.split(/\s+/).includes(mark);
          if (own) {
            if (has !== wanted) wanted = undefined;
            continue;
          }
          if (has !== before.split(/\s+/).includes(mark) && (has || byApp[mark])) wanted = has;
          byApp[mark] = has;
        }
        now[mark] = wanted ?? now[mark];
      }
      setClasses(item, now);
    },

    _clear(this: SpInstance, item: HTMLElement): void {
      this._mark(item, false, false);
    },

    _describe(this: SpInstance, item: HTMLElement): void {
      const { invalid } = this._marks(item).now;
      // Leaves attributes from the markup alone until there is an error to end.
      if (!invalid && !this._described.has(item)) return;
      if (invalid) this._described.add(item);
      else this._described.delete(item);
      for (const answer of this._answers(item) as Answer[]) {
        if (invalid) answer.setAttribute("aria-invalid", "true");
        else answer.removeAttribute("aria-invalid");
      }
      const error = item.querySelector<HTMLElement>(".questionnaire-error");
      if (!error) return;
      setToken(item, "aria-describedby", ensureId(error), invalid);
    },

    _sync(this: SpInstance, records: MutationRecord[] = []): void {
      const values = oldClasses(records);
      const items: HTMLElement[] = this._items();
      const before = this._current as HTMLElement | undefined;

      let picked: HTMLElement | undefined;
      for (const item of this.el.querySelectorAll<HTMLElement>(ITEM)) {
        rememberState(item, "active");
        const writes = classWrites(item, values.get(item) ?? []);
        const wanted = wantedState(item, writes, "active");
        if (wanted && item !== before && items.includes(item)) picked ??= item;

        item.tabIndex = -1;
        const title = item.querySelector<HTMLElement>(".questionnaire-title");
        if (title && !item.hasAttribute("aria-label") && !item.hasAttribute("aria-labelledby")) {
          item.setAttribute("aria-labelledby", ensureId(title));
        }
        const description = item.querySelector<HTMLElement>(".questionnaire-description");
        if (description) setToken(item, "aria-describedby", ensureId(description), true);
        const error = item.querySelector(".questionnaire-error");
        if (error && !error.hasAttribute("role")) error.setAttribute("role", "alert");
        this._keepMarks(item, writes);
        this._describe(item);
        this._label(item);
      }

      // The question on screen can be disabled or removed. The next one is then
      // in its place.
      const following = (item: HTMLElement) =>
        before && before.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING;
      const current =
        picked ??
        items.find((item) => item === before) ??
        items.find((item) => item.classList.contains("active")) ??
        (before?.isConnected ? items.find(following) : undefined) ??
        items[Math.min(this._at ?? 0, items.length - 1)];

      const focused = before?.contains(document.activeElement);
      this._show(current);
      if (!before || !current || current === before) return;
      if (focused) current.focus();
      if (!picked) this._report();
    },

    _show(this: SpInstance, current: HTMLElement | undefined): void {
      this._current = current;
      const items: HTMLElement[] = this._items();
      for (const item of this.el.querySelectorAll(ITEM)) setClasses(item, { active: item === current });

      const index = this.index();
      const last = index === items.length - 1;
      this._at = Math.max(0, index);
      this._toggle(".questionnaire-previous", index > 0);
      this._toggle(".questionnaire-skip", !!current && !isOn(current, "data-sp-required"));
      this._toggle(".questionnaire-next", !last);
      this._toggle(".questionnaire-submit", last);

      this._write(".questionnaire-current", index + 1);
      this._write(".questionnaire-total", items.length);
      this.el.style.setProperty("--sp-questionnaire-index", String(index));
      this.el.style.setProperty("--sp-questionnaire-count", String(items.length));
      for (const progress of this.el.querySelectorAll(".questionnaire-progress")) {
        if (!progress.hasAttribute("role")) progress.setAttribute("role", "status");
      }
    },

    _toggle(this: SpInstance, selector: string, visible: boolean): void {
      for (const button of this.el.querySelectorAll<HTMLElement>(selector)) button.hidden = !visible;
    },

    _write(this: SpInstance, selector: string, value: number): void {
      for (const el of this.el.querySelectorAll(selector)) {
        if (el.textContent !== String(value)) el.textContent = String(value);
      }
    },

    _keys(this: SpInstance): string {
      const mode = this.el.getAttribute("data-sp-shortcuts");
      return mode === "letters" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ" : mode === "numbers" ? "123456789" : "";
    },

    // Shows each choice's key and tells screen readers about it.
    _label(this: SpInstance, item: HTMLElement): void {
      const keys: string = this._keys();
      const choices = (this._answers(item) as Answer[]).filter(isChoice);
      for (const shortcut of item.querySelectorAll<HTMLElement>(".questionnaire-choice-shortcut")) {
        const input = shortcut.closest(".questionnaire-choice")?.querySelector("input");
        const key = input ? keys[choices.indexOf(input)] : undefined;
        shortcut.hidden = !key;
        shortcut.setAttribute("aria-hidden", "true");
        if (key && shortcut.textContent !== key) shortcut.textContent = key;
        if (key) input!.setAttribute("aria-keyshortcuts", key);
        else input?.removeAttribute("aria-keyshortcuts");
      }
    },

    _report(this: SpInstance): void {
      this.emit("change", { item: this._current, index: this.index(), count: this.count() });
    },

    _answered(this: SpInstance, target: Element): void {
      const item = target.closest<HTMLElement>(ITEM);
      if (!item || !(this._answers(item) as Element[]).includes(target)) return;
      if (isTyped(target) && isFilled(target as Answer)) {
        for (const answer of this._answers(item)) {
          if (isRadio(answer) && answer.name === (target as Answer).name) answer.checked = false;
        }
      }
      this._clear(item);
    },

    // A text field that shares its name with the choices is one of the answers,
    // so it is left out while it is empty or a radio button is checked.
    _dropUnused(this: SpInstance, data: FormData): void {
      const entries = [...data];
      for (const item of this._items()) {
        const answers: Answer[] = this._answers(item);
        const given: Answer[] = this._given(item);
        for (const answer of answers) {
          const { name, value } = answer;
          if (!name || isChoice(answer) || given.includes(answer)) continue;
          if (!answers.some((other) => isChoice(other) && other.name === name)) continue;
          const at = entries.map((entry) => entry[0] === name && entry[1] === value).lastIndexOf(true);
          if (at >= 0) entries.splice(at, 1);
        }
      }
      // All of it again, as an entry that is added back alone would end up last.
      for (const name of [...data.keys()]) data.delete(name);
      for (const [name, value] of entries) data.append(name, value);
    },

    _onSubmit(this: SpInstance, e: SubmitEvent): void {
      if ((e.submitter as HTMLButtonElement | null)?.formNoValidate || this._check()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },

    // Goes to the first question that still needs an answer.
    _check(this: SpInstance): boolean {
      const invalid = (this._items() as HTMLElement[]).find((item) => !this._validate(item));
      if (!invalid) return true;
      if (invalid === this._current) this._focusAnswer(invalid);
      else if (this._allows(invalid)) {
        this._go(invalid);
        this._focusAnswer(invalid);
      }
      return false;
    },

    _submit(this: SpInstance): void {
      const button = this.el.querySelector<HTMLButtonElement>(".questionnaire-submit");
      if (button?.disabled || !this._check()) return;
      (this.el as HTMLFormElement).requestSubmit(button?.type === "submit" ? button : undefined);
    },

    _focusAnswer(this: SpInstance, item: HTMLElement): void {
      const refused: Answer | undefined = this._refused(item);
      const target: HTMLElement = refused ?? this._given(item)[0] ?? this._answers(item)[0] ?? item;
      target.focus();
      refused?.reportValidity();
    },

    _allows(this: SpInstance, item: HTMLElement): boolean {
      return this.emit("beforechange", { item, index: this._items().indexOf(item) });
    },

    _go(this: SpInstance, item: HTMLElement, focus = true): void {
      this._show(item);
      // Reads out the question, and keeps the focus off a button that is gone.
      if (focus) item.focus();
      this._report();
    },

    to(this: SpInstance, target: number | HTMLElement, focus = true): void {
      const items: HTMLElement[] = this._items();
      const item = typeof target === "number" ? items[target] : items.find((other) => other === target);
      if (item && item !== this._current && this._allows(item)) this._go(item, focus);
    },

    prev(this: SpInstance): void {
      this.to(this.index() - 1);
    },

    next(this: SpInstance): void {
      if (!this._current || this.index() === this.count() - 1) return;
      if (this._validate(this._current)) this.to(this.index() + 1);
      else this._focusAnswer(this._current);
    },

    skip(this: SpInstance): void {
      const item = this._current as HTMLElement | undefined;
      if (!item || isOn(item, "data-sp-required")) return;
      const at = this.index();
      const following = (): HTMLElement | undefined => {
        const items: HTMLElement[] = this._items();
        return items[items.includes(item) ? items.indexOf(item) + 1 : at];
      };
      const planned = following();
      if (planned && !this._allows(planned)) return;

      const filled = (this._answers(item) as Answer[]).filter(isFilled);
      for (const answer of filled.filter(isRadio)) (answer as HTMLInputElement).checked = false;
      const answers = filled.filter((answer) => !isRadio(answer));
      // One at a time, as a framework works out its next state from what it
      // rendered last. React only hears of a checkbox by its click.
      const clear = (): void => {
        const answer = answers.shift();
        if (answer && isFilled(answer)) {
          if (isChoice(answer)) answer.click();
          else {
            if (answer instanceof HTMLSelectElement) answer.value = "";
            else setInputValue(answer, "");
            for (const type of ["input", "change"]) answer.dispatchEvent(new Event(type, { bubbles: true }));
          }
        }
        if (answers.length) queueMicrotask(clear);
        else finish();
      };
      const finish = (): void => {
        // A cleared radio button has no event of its own to tell the app.
        this.emit("skip", { item, index: at });
        this._mark(item, false, true);
        // An app can add or leave out questions when an answer goes, this one too.
        if (this._current !== item) return;
        const next = following();
        if (next) this._go(next);
        else this._submit();
      };
      clear();
    },

    index(this: SpInstance): number {
      return this._items().indexOf(this._current);
    },

    count(this: SpInstance): number {
      return this._items().length;
    },

    _confirm(this: SpInstance): void {
      if (this.index() === this.count() - 1) this._submit();
      else this.next();
    },

    _onKeydown(this: SpInstance, e: KeyboardEvent): void {
      const item = this._current as HTMLElement | undefined;
      const target = e.target as Element;
      if (!item || e.defaultPrevented || isComposing(e)) return;
      const { key } = e;

      if (key === "Enter" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        if (!e.repeat) this._confirm();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !item.contains(target)) return;

      if (key === "ArrowUp" || key === "ArrowDown") {
        if (this._moveFocus(target, key === "ArrowDown" ? 1 : -1)) e.preventDefault();
        return;
      }

      if (key === "ArrowLeft" || key === "ArrowRight") {
        if (isTyped(target) || isRadio(target)) return;
        e.preventDefault();
        if (e.repeat) return;
        const forward = (key === "ArrowRight") !== (getComputedStyle(this.el).direction === "rtl");
        if (!forward) this.prev();
        else if (this._isDone(item)) this.next();
        return;
      }

      if (key === "Enter") {
        // Safari leaves the focus on the question when an answer is clicked.
        const answer = target === item ? this._given(item)[0] : (this._answers(item) as Answer[]).find((other) => other === target);
        if (target !== item && (!(answer instanceof HTMLInputElement) || ["file", "color"].includes(answer.type))) return;
        if (!answer) return;
        e.preventDefault();
        if (!e.repeat && (isChoice(answer) ? answer.checked : this._isDone(item))) this._confirm();
        return;
      }

      if (isTyped(target)) return;
      const at = this._keys().indexOf(key.toUpperCase());
      const choice = at >= 0 && key.length === 1 ? (this._answers(item) as Answer[]).filter(isChoice)[at] : undefined;
      if (!choice) return;
      e.preventDefault();
      if (e.repeat) return;
      choice.focus();
      choice.click();
    },

    // Radio buttons move among themselves. This adds the way between them and a
    // text field, and between checkboxes.
    _moveFocus(this: SpInstance, from: Element, step: 1 | -1): boolean {
      const answers: Answer[] = this._answers(this._current);
      const at = answers.indexOf(from as Answer);
      if (at < 0 && from !== this._current) return false;
      if (isTyped(from) && (isFilled(from as Answer) || !LINE_INPUTS.includes((from as HTMLInputElement).type))) return false;

      const to =
        at < 0
          ? (this._given(this._current)[0] ?? answers.at(step === 1 ? 0 : -1))
          : answers[(at + step + answers.length) % answers.length];
      if (!to || to === from || (isRadio(from) && isRadio(to))) return false;
      to.focus();
      if (isRadio(to)) to.click();
      return true;
    },
  },
});
