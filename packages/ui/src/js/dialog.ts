// Modal dialog on a native <dialog>.

import { define } from "./define";
import { Togglable } from "./mixins/togglable";
import { ClickToShow } from "./mixins/click-to-show";
import { Modalable } from "./mixins/modalable";
import { Dismissable } from "./mixins/dismissable";

export const Dialog = define({
  name: "dialog",
  selector: ".dialog",
  mixins: [Togglable, ClickToShow, Modalable, Dismissable],
});
