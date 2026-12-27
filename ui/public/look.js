// The look the person chose, from the end of the address (`address` in ant_farm/__main__.py), before the first paint: a
// page that starts dark and turns light is a flash. src/lib/look.ts goes on from here.
for (const [name, value] of new URLSearchParams(location.hash.slice(1))) {
  if (name === "letter") document.documentElement.style.setProperty("--letter", `${parseFloat(value)}px`);
  else if (["mode", "motion", "spacing"].includes(name)) document.documentElement.dataset[name] = value;
}
