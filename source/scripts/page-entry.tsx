import { createRoot } from "react-dom/client";
import { ToolPage, type Slug } from "@/components/pages/pages";
import { todayInIndia } from "@/lib/dates";

const app = document.getElementById("app")!;
createRoot(app).render(<ToolPage slug={app.dataset.page as Slug} today={todayInIndia()} />);
