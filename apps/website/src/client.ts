import { fillIn } from "./scene/older";

/**
 * What runs in the browser. The build has written the page in full and nothing in it has a state, so there is no React
 * here to take it over: that would be 110 kB more, and work before the first scroll. What moves is moved by scene/.
 */
fillIn();
const has = (id: string) => document.getElementById(id) !== null;
if (has("hero")) void import("./scene/start");
else if (has("install")) void import("./scene/guide");
else if (has("pwa")) void import("./scene/phone");
else if (has("apps")) void import("./scene/apps");
else if (has("own")) void import("./scene/letters");
else if (has("desktop")) void import("./scene/remote");
else if (has("across")) void import("./scene/across");
else if (has("files")) void import("./scene/files");
else if (has("theme")) void import("./scene/page");
