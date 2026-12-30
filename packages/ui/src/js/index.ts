// Starting Point UI — JavaScript entry.

import { getInstance, start } from "./observer";
import { inlineEvents } from "./inline-events";
import type { ComponentFactory, SpInstance } from "./define";
import { Carousel } from "./carousel";
import { MessageScroller } from "./message-scroller";
import { Command } from "./command";
import { Dialog } from "./dialog";
import { Drawer } from "./drawer";
import { Sheet } from "./sheet";
import { Popover } from "./popover";
import { Tooltip } from "./tooltip";
import { Dropdown } from "./dropdown";
import { ContextMenu } from "./context-menu";
import { Calendar } from "./calendar";
import { Chart } from "./chart";
import { DatePicker } from "./date-picker";
import { Resizable } from "./resizable";
import { Combobox } from "./combobox";
import { Tabs } from "./tabs";
import { CodeBlock } from "./code-block";
import { Collapsible } from "./collapsible";
import { Accordion } from "./accordion";
import { ActionBar } from "./action-bar";
import { InputOtp } from "./input-otp";
import { Questionnaire } from "./questionnaire";
import { Toc } from "./toc";

import { toast, ToastTrigger } from "./toast";
import { Slider, SliderRange } from "./slider";
import { Avatar } from "./avatar";
import { Breadcrumb } from "./breadcrumb";
import { Pagination } from "./pagination";
import { Sidebar } from "./sidebar";
import { Navbar } from "./navbar";
import { NavbarContent } from "./navbar-content";
import { NavbarCollapse } from "./navbar-collapse";

const components: ComponentFactory[] = [
  Carousel,
  MessageScroller,
  Command,
  Dialog,
  Drawer,
  Sheet,
  Popover,
  Tooltip,
  Dropdown,
  ContextMenu,
  Calendar,
  Chart,
  DatePicker,
  Resizable,
  Combobox,
  Tabs,
  Collapsible,
  Accordion,
  ActionBar,
  InputOtp,
  CodeBlock,
  Questionnaire,
  Toc,
  ToastTrigger,
  Avatar,
  Breadcrumb,
  Slider,
  SliderRange,
  Pagination,
  Sidebar,
  Navbar,
  NavbarContent,
  NavbarCollapse,
];

const carousel = (el: HTMLElement): SpInstance | null => getInstance(el, Carousel);
const messageScroller = (el: HTMLElement): SpInstance | null =>
  getInstance(el, MessageScroller);
const command = (el: HTMLElement): SpInstance | null => getInstance(el, Command);
const dialog = (el: HTMLElement): SpInstance | null => getInstance(el, Dialog);
const drawer = (el: HTMLElement): SpInstance | null => getInstance(el, Drawer);
const sheet = (el: HTMLElement): SpInstance | null => getInstance(el, Sheet);
const popover = (el: HTMLElement): SpInstance | null => getInstance(el, Popover);
const tooltip = (el: HTMLElement): SpInstance | null => getInstance(el, Tooltip);
const dropdown = (el: HTMLElement): SpInstance | null => getInstance(el, Dropdown);
const contextMenu = (el: HTMLElement): SpInstance | null => getInstance(el, ContextMenu);
const calendar = (el: HTMLElement): SpInstance | null => getInstance(el, Calendar);
const chart = (el: HTMLElement): SpInstance | null => getInstance(el, Chart);
const datePicker = (el: HTMLElement): SpInstance | null => getInstance(el, DatePicker);
const resizable = (el: HTMLElement): SpInstance | null => getInstance(el, Resizable);
const combobox = (el: HTMLElement): SpInstance | null => getInstance(el, Combobox);
const tabs = (el: HTMLElement): SpInstance | null => getInstance(el, Tabs);
const collapsible = (el: HTMLElement): SpInstance | null => getInstance(el, Collapsible);
const accordion = (el: HTMLElement): SpInstance | null => getInstance(el, Accordion);
const actionBar = (el: HTMLElement): SpInstance | null => getInstance(el, ActionBar);
const inputOtp = (el: HTMLElement): SpInstance | null => getInstance(el, InputOtp);
const codeBlock = (el: HTMLElement): SpInstance | null => getInstance(el, CodeBlock);
const questionnaire = (el: HTMLElement): SpInstance | null => getInstance(el, Questionnaire);
const toc = (el: HTMLElement): SpInstance | null => getInstance(el, Toc);
const slider = (el: HTMLElement): SpInstance | null => getInstance(el, Slider);
const sliderRange = (el: HTMLElement): SpInstance | null => getInstance(el, SliderRange);
const avatar = (el: HTMLElement): SpInstance | null => getInstance(el, Avatar);
const breadcrumb = (el: HTMLElement): SpInstance | null => getInstance(el, Breadcrumb);
const pagination = (el: HTMLElement): SpInstance | null => getInstance(el, Pagination);
const sidebar = (el: HTMLElement): SpInstance | null => getInstance(el, Sidebar);
const navbar = (el: HTMLElement): SpInstance | null => getInstance(el, Navbar);
const navbarContent = (el: HTMLElement): SpInstance | null => getInstance(el, NavbarContent);
const navbarCollapse = (el: HTMLElement): SpInstance | null => getInstance(el, NavbarCollapse);

export {
  Avatar,
  Breadcrumb,
  Carousel,
  MessageScroller,
  Command,
  Dialog,
  Drawer,
  Sheet,
  Popover,
  Tooltip,
  Dropdown,
  ContextMenu,
  Calendar,
  Chart,
  DatePicker,
  Resizable,
  Combobox,
  Tabs,
  Collapsible,
  Accordion,
  ActionBar,
  InputOtp,
  CodeBlock,
  Questionnaire,
  Toc,
  Slider,
  SliderRange,
  Sidebar,
  Navbar,
  NavbarContent,
  NavbarCollapse,
  carousel,
  messageScroller,
  command,
  dialog,
  drawer,
  sheet,
  popover,
  tooltip,
  dropdown,
  contextMenu,
  calendar,
  chart,
  datePicker,
  resizable,
  combobox,
  tabs,
  collapsible,
  accordion,
  actionBar,
  inputOtp,
  codeBlock,
  questionnaire,
  toc,
  slider,
  sliderRange,
  avatar,
  breadcrumb,
  pagination,
  sidebar,
  navbar,
  navbarContent,
  navbarCollapse,
  toast,
  start,
};
export type { SpInstance };

declare global {
  interface Window {
    sp: {
      carousel: typeof carousel;
      messageScroller: typeof messageScroller;
      command: typeof command;
      dialog: typeof dialog;
      drawer: typeof drawer;
      sheet: typeof sheet;
      popover: typeof popover;
      tooltip: typeof tooltip;
      dropdown: typeof dropdown;
      contextMenu: typeof contextMenu;
      calendar: typeof calendar;
      chart: typeof chart;
      datePicker: typeof datePicker;
      resizable: typeof resizable;
      combobox: typeof combobox;
      tabs: typeof tabs;
      collapsible: typeof collapsible;
      accordion: typeof accordion;
      actionBar: typeof actionBar;
      inputOtp: typeof inputOtp;
      codeBlock: typeof codeBlock;
      questionnaire: typeof questionnaire;
      toc: typeof toc;
      slider: typeof slider;
      sliderRange: typeof sliderRange;
      avatar: typeof avatar;
      breadcrumb: typeof breadcrumb;
      pagination: typeof pagination;
      sidebar: typeof sidebar;
      navbar: typeof navbar;
      navbarContent: typeof navbarContent;
      navbarCollapse: typeof navbarCollapse;
      toast: typeof toast;
    };
  }
}

if (typeof document !== "undefined") {
  window.sp = {
    carousel,
    messageScroller,
    command,
    dialog,
    drawer,
    sheet,
    popover,
    tooltip,
    dropdown,
    contextMenu,
    calendar,
    chart,
    datePicker,
    resizable,
    combobox,
    tabs,
    collapsible,
    accordion,
    actionBar,
    inputOtp,
    codeBlock,
    questionnaire,
    toc,
    slider,
  sliderRange,
    avatar,
    breadcrumb,
    pagination,
    sidebar,
    navbar,
    navbarContent,
    navbarCollapse,
    toast,
  };

  const run = () => {
    inlineEvents();
    start(components);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }
}
