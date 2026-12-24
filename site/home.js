// Passes the pointer, the slider and the size of each canvas to site/worker.js, which draws, and shows its numbers.
const worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" });
const canvases = [...document.querySelectorAll("canvas")];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const send = (canvas, message, move) => worker.postMessage({ id: canvases.indexOf(canvas), ...message }, move);
const count = (n) => n.toLocaleString("en");
const percent = (millionths) => `${(millionths / 1e4).toFixed(2)}%`;
const fill = (name, text) => (document.querySelector(`[data-is="${name}"]`).textContent = text);

const shows = {
  heart({ ms, counts }) {
    fill("triangles", count(counts[2]));
    fill("error", percent(counts[3]));
    fill("ms", `${Math.round(ms)} ms`);
  },
  levels({ ms, counts }) {
    for (let level = 0; level < 5; level++) {
      fill(`level-${level}`, count(counts[level]));
      fill(`error-${level}`, level ? percent(counts[10 + level]) : "–");
    }
    fill("levels-ms", `All five in ${Math.round(ms)} ms, in this browser.`);
  },
  order({ counts }) {
    fill("order-random", (counts[1] / 1000).toFixed(2));
    fill("order-ours", (counts[2] / 1000).toFixed(2));
  },
};
worker.onmessage = ({ data }) => shows[canvases[data.id].dataset.kind](data);

const sizes = new ResizeObserver((entries) => {
  for (const { target, contentRect: box } of entries) send(target, { size: [Math.round(box.width), Math.round(box.height)] });
});
const seen = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) send(target, { visible: isIntersecting });
}, { rootMargin: "200px" });

for (const canvas of canvases) {
  const picture = canvas.transferControlToOffscreen();
  send(canvas, { start: { canvas: picture, kind: canvas.dataset.kind, still: calm.matches } }, [picture]);
  sizes.observe(canvas);
  seen.observe(canvas);

  const turn = (x, y) => send(canvas, { orbit: [x * -0.008, y * 0.008] });
  let held;
  canvas.addEventListener("pointerdown", (event) => {
    held = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!held) return;
    turn(event.clientX - held[0], event.clientY - held[1]);
    held = [event.clientX, event.clientY];
  });
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, () => (held = undefined));
  canvas.addEventListener("keydown", (event) => {
    const way = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[event.key];
    if (!way) return;
    event.preventDefault();
    turn(...way);
  });
}
document.addEventListener("visibilitychange", () => canvases.forEach((canvas) => send(canvas, { hidden: document.hidden })));
calm.addEventListener("change", () => canvases.forEach((canvas) => send(canvas, { still: calm.matches })));

// From every triangle on the left to 500 on the right. Each step removes the same share of them.
const slider = document.querySelector("input"), ALL = 199994, FEWEST = 500;
const want = () => {
  const triangles = Math.round(ALL * (FEWEST / ALL) ** (slider.value / slider.max));
  slider.setAttribute("aria-valuetext", `${count(triangles)} triangles`);
  send(canvases[0], { want: triangles });
};
slider.addEventListener("input", want);
want();

const speed = document.querySelector(".speed");
new IntersectionObserver(([{ isIntersecting }]) => speed.classList.toggle("is-on", isIntersecting), { threshold: 0.4 }).observe(speed);
