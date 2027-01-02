---
title: A shadcn/ui Alternative Without React
description: A free, open source shadcn/ui alternative for Tailwind CSS that works with plain HTML and any framework.
date: 2027-01-02
cover: Tailwind CSS dashboard in the shadcn/ui style, built without React
tags: [tailwindcss, css, html, webdev]
---

[shadcn/ui](https://ui.shadcn.com) is one of the most popular ways to build a good-looking interface with Tailwind CSS. It pioneered the neutral, minimalist design that you now see all over the web, but its components only work in React.

We built [Starting Point UI](https://startingpointui.com) as a free, open source shadcn/ui alternative that works everywhere. Use it in frameworks like Vue, Svelte and Angular, in template engines like Blade, EJS and Jinja, with htmx, or as plain HTML.

## What is Starting Point UI?

It's an npm package with two parts. The first is a set of CSS classes for Tailwind CSS, like `btn`, `card` and `dialog`. Add them to your HTML, and you get the same beautiful design as shadcn/ui.

The second is the JavaScript behind the interactive components. It opens dialogs, switches tabs, and automatically handles accessibility for you.

## Components are classes

In shadcn/ui, a button is a React component that you import and give props:

```tsx
import { Button } from "@/components/ui/button"

<Button variant="outline" size="sm">Save</Button>
```

In Starting Point UI, it's a normal button with classes:

```html
<button class="btn btn-outline btn-sm">Save</button>
```

Larger components work the same way. Here is a card in shadcn/ui:

```tsx
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

<Card>
  <CardHeader>
    <CardTitle>Your profile</CardTitle>
    <CardDescription>Shown to your team.</CardDescription>
  </CardHeader>
  <CardContent>
    <Field>
      <FieldLabel htmlFor="name">Name</FieldLabel>
      <Input id="name" />
    </Field>
  </CardContent>
</Card>
```

And this is the same card in Starting Point UI:

```html
<div class="card">
  <div class="card-header">
    <h2 class="card-title">Your profile</h2>
    <p class="card-description">Shown to your team.</p>
  </div>
  <div class="card-content">
    <div class="field">
      <label class="label" for="name">Name</label>
      <input class="input" id="name" />
    </div>
  </div>
</div>
```

The names are almost the same, so shadcn/ui users will feel at home.

![Tailwind CSS components like a payment card, chart, calendar, music player and team list](/images/articles/shadcn-ui-alternative-without-react/components.webp)

## Interactive components

Components that people interact with, like dialogs, menus and tabs, are also just HTML. Take a dialog, for example. This is how you write one in shadcn/ui:

```tsx
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

<Dialog>
  <DialogTrigger render={<Button />}>Edit profile</DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Edit profile</DialogTitle>
    </DialogHeader>
    <DialogFooter>
      <DialogClose render={<Button />}>Close</DialogClose>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

And this is the same dialog in Starting Point UI:

```html
<button id="edit" class="btn">Edit profile</button>

<dialog class="dialog" data-sp-toggle="#edit">
  <div class="dialog-panel">
    <div class="dialog-header">
      <h2 class="dialog-title">Edit profile</h2>
    </div>
    <div class="dialog-footer">
      <button class="btn" data-sp-dismiss>Close</button>
    </div>
  </div>
</dialog>
```

That's all you need. You don't have to write any JavaScript yourself, but there are [events and methods](https://startingpointui.com/components/dialog#javascript) if you want to.

![Tailwind CSS command menu with suggestions, people and keyboard shortcuts](/images/articles/shadcn-ui-alternative-without-react/command.webp)

## Accessible out of the box

Accessibility is handled for you, just like you're used to from shadcn/ui. That includes keyboard navigation, focus and support for screen readers.

Take a menu, for example. This is all you write:

```html
<button id="options" class="btn">Options</button>

<div class="dropdown" data-sp-toggle="#options">
  <button class="dropdown-item">Edit</button>
  <button class="dropdown-item">Share</button>
</div>
```

And this is what Starting Point UI turns it into:

```html
<button
  id="options"
  class="btn"
  aria-haspopup="menu"
  aria-expanded="false"
  aria-controls="sp-1"
>
  Options
</button>

<div
  id="sp-1"
  class="dropdown"
  data-sp-toggle="#options"
  popover="manual"
  role="menu"
  aria-labelledby="options"
>
  <button class="dropdown-item" role="menuitem" tabindex="-1">Edit</button>
  <button class="dropdown-item" role="menuitem" tabindex="-1">Share</button>
</div>
```

## Easy to customize

Your brand is unique, so you probably want the components to fit your own design. There are three easy ways to do that.

### Add Tailwind CSS classes

To change a single component, add classes to it like you normally would:

```html
<button class="btn rounded-full bg-blue-600 px-8 text-white">Sign up</button>
```

Our styles are in a lower CSS layer, so your own classes always win. You never need `!important`, and the order of the classes doesn't matter.

### Style a component everywhere

To change all buttons at once, style the class in your own CSS file:

```css
@utility btn {
  @apply rounded-full;
}
```

### Use a shadcn/ui theme

The colors use the same CSS variables as shadcn/ui, so you can paste in any theme made for it. You can also change a few colors yourself:

```css
:root {
  --primary: oklch(0.55 0.2 250);
  --primary-foreground: oklch(1 0 0);
}
```

Dark mode is included too. Add the `dark` class to `<html>` to turn it on.

![Tailwind CSS dashboard in four color themes, two light and two dark](/images/articles/shadcn-ui-alternative-without-react/themes.webp)

## How to get started

Try the CDN for a quick setup, or check out the [installation guide](https://startingpointui.com/guides/installation).

For the CDN, paste this into an HTML file and open it in your browser:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Starting Point UI</title>
    <script src="https://cdn.jsdelivr.net/npm/starting-point-ui@0.47.0/dist/cdn.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.5"></script>
  </head>
  <body class="grid min-h-screen place-items-center">
    <button id="try-me" class="btn">Click me</button>

    <dialog class="dialog" data-sp-toggle="#try-me">
      <div class="dialog-panel">
        <div class="dialog-header">
          <h1 class="dialog-title">Wow, it works! 🎉</h1>
          <p class="dialog-description">That was easy, right?</p>
        </div>
        <div class="dialog-footer">
          <button class="btn" data-sp-dismiss>Nice</button>
        </div>
      </div>
    </dialog>
  </body>
</html>
```
