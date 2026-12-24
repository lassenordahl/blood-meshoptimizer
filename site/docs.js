// Marks the section being read in the menu.
const links = new Map([...document.querySelectorAll("nav a")].map((link) => [link.hash.slice(1), link]));
const headings = [...document.querySelectorAll("article h2, article h3")].filter((heading) => links.has(heading.id));

function mark() {
  // The last sections are too short to reach the top of the window.
  const atEnd = innerHeight + scrollY > document.documentElement.scrollHeight - 4;
  const reading = atEnd ? headings.at(-1) : headings.findLast((heading) => heading.getBoundingClientRect().top < 120) ?? headings[0];
  for (const [id, link] of links) link.toggleAttribute("aria-current", id === reading.id);
}
addEventListener("scroll", mark, { passive: true });
mark();
