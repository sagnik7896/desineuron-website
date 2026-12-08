"use strict";

const trace = document.querySelector(".blog-trace");
if (trace && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      trace.classList.add("is-entered");
      observer.disconnect();
    }
  });
  observer.observe(trace);
}

const checklist = document.querySelector(".blog-checklist");
if (checklist) {
  const items = [...checklist.querySelectorAll("input[type=checkbox]")];
  const score = checklist.querySelector("output");
  const progress = checklist.querySelector("progress");
  const update = () => {
    const checked = items.filter(item => item.checked).length;
    progress.value = checked;
    score.textContent = `${checked} of ${items.length} checked`;
  };
  checklist.addEventListener("change", update);
  window.addEventListener("pageshow", update);
  update();
  progress.hidden = false;
  score.hidden = false;
}
