import type { CSSProperties } from "react";

type Box = [left: number, top: number, width: number, height: number];
/** In the order they fall and lie on each other. box: in percent. depth: in px towards the one who looks. */
const THINGS: { name: string; box: Box; shadow: Box; depth: number }[] = [
  { name: "monitor", box: [58.636, 7.241, 24.432, 63.448], shadow: [57.102, 48.966, 41.023, 25], depth: -90 },
  { name: "laptop", box: [14.091, 9.655, 34.091, 79.31], shadow: [6.307, 47.931, 48.011, 42.759], depth: -50 },
  { name: "server", box: [83.636, 35.172, 10.568, 41.724], shadow: [79.489, 62.241, 19.375, 23.276], depth: -30 },
  { name: "mini", box: [3.409, 63.448, 11.477, 18.966], shadow: [1.364, 70.172, 14.602, 15.517], depth: 10 },
  { name: "figure", box: [35.795, 10.345, 29.318, 74.138], shadow: [36.25, 64.655, 41.25, 30.862], depth: 70 },
  { name: "phone", box: [63.295, 37.241, 8.523, 47.931], shadow: [61.364, 72.069, 26.023, 18.276], depth: 70 },
];
const place = ([left, top, width, height]: Box) => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
});
/** The corners of the two screens, from the upper left one clockwise, in parts of the picture. */
const SCREENS = {
  laptop: [
    [0.15098, 0.15949],
    [0.41354, 0.11957],
    [0.4264, 0.62446],
    [0.16229, 0.68375],
  ],
  phone: [
    [0.64672, 0.38891],
    [0.71155, 0.40041],
    [0.70285, 0.83628],
    [0.63783, 0.82099],
  ],
} satisfies Record<string, [x: number, y: number][]>;

/**
 * In the page itself, as the desk is there long before the scripts of the page: each thing falls once all its pictures
 * are there, the next one a moment later. Over a slow line they come one by one, whole, and none before its shadow or
 * without its face. The small one and its phone fall together, and are fetched before the rest.
 */
const LAND = `{const d=document.querySelector(".desk-things"),R=[];let on
const get=(n,p)=>{const i=new Image;i.fetchPriority=p;i.src="/pictures/desk/"+document.documentElement.dataset.theme+"-"+n+".webp";(d.kept||=[]).push(i);return i.decode().catch(()=>0)}
const next=()=>{const g=R.sort((a,b)=>a[0]-b[0]).shift();on=!!g;if(g){for(const n of g[1])for(const e of d.querySelectorAll(".t-"+n+",.s-"+n))e.classList.add("in");setTimeout(next,90)}}
for(const[at,g,more,p]of[[5,["figure","phone"],["eyes","mouth","happy"],"high"],[2,["laptop"],[],"auto"],[1,["monitor"],[],"auto"],[3,["server"],[],"low"],[4,["mini"],[],"low"]])Promise.all([...g,...g.map(n=>n+"-shadow"),...more].map(n=>get(n,p))).then(()=>{R.push([at,g]);if(!on)on=setTimeout(next,150)})}`;

/**
 * All the computers around the small one, each a picture of its own: they fall onto the desk, and have a depth.
 * scene/desk.ts turns it and moves the eyes, scene/scroll.ts takes the app out of the two screens.
 */
export const Desk = () => (
  <div className="desk-view" aria-hidden="true">
    <div className="desk-things">
      {THINGS.map(({ name, shadow, depth }) => (
        <div key={name} className={`shade s-${name}`} style={{ "--z": depth } as CSSProperties}>
          <i style={place(shadow)} />
        </div>
      ))}
      {THINGS.map(({ name, box, depth }) => (
        <div key={name} className={`thing t-${name}`} style={{ "--z": depth } as CSSProperties}>
          <i style={place(box)}>
            {name === "laptop" && <span className="empty" />}
            {name === "figure" && (
              <span className="face">
                <i className="eyes" />
                <i className="mouth" />
                <i className="happy" />
              </span>
            )}
          </i>
          {(name === "laptop" || name === "phone") &&
            SCREENS[name].map(([x, y]) => <b key={`${x}`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }} />)}
        </div>
      ))}
    </div>
    <script dangerouslySetInnerHTML={{ __html: LAND }} />
  </div>
);
