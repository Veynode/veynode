import { createFileRoute } from "@tanstack/react-router";

import { Home } from "../sections/Home";
import { homeHead } from "../seo";

export const Route = createFileRoute("/zh")({ head: () => homeHead("zh"), component: Home });
