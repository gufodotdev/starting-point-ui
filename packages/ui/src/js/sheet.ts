// Modal <dialog> that slides in from a screen edge (edge/animation in CSS).

import { define } from "./define";
import { Togglable } from "./mixins/togglable";
import { ClickToShow } from "./mixins/click-to-show";
import { Modalable } from "./mixins/modalable";
import { Dismissable } from "./mixins/dismissable";

export const Sheet = define({
  name: "sheet",
  selector: ".sheet",
  mixins: [Togglable, ClickToShow, Modalable, Dismissable],
});
