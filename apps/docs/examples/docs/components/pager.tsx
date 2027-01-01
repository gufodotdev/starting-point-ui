import { ArrowLeft, ArrowRight } from "lucide-react";

export function Pager() {
  return (
    <nav className="mt-12 flex flex-wrap gap-4" aria-label="More pages">
      <a href="#" className="btn btn-outline">
        <ArrowLeft className="icon-start rtl:rotate-180" />
        Accept payments
      </a>
      <a href="#" className="btn btn-outline ms-auto">
        Authentication
        <ArrowRight className="icon-end rtl:rotate-180" />
      </a>
    </nav>
  );
}
