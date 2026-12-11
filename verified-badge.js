export function createOfficialBadge(profile) {
  if (!profile?.is_owner) return null;

  const badge = document.createElement("button");
  badge.type = "button";
  badge.className = "official-mv-badge";
  badge.setAttribute("aria-label", "Officially verified by MOD VAULT");
  badge.setAttribute("aria-expanded", "false");
  badge.innerHTML = '<span class="official-mv-badge-mark" aria-hidden="true">M</span><span class="official-mv-badge-popover" role="status">Officially verified by MOD VAULT</span>';
  badge.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = badge.classList.toggle("is-open");
    badge.setAttribute("aria-expanded", String(open));
  });
  badge.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      badge.classList.remove("is-open");
      badge.setAttribute("aria-expanded", "false");
      badge.blur();
    }
  });
  document.addEventListener("click", (event) => {
    if (!badge.contains(event.target)) {
      badge.classList.remove("is-open");
      badge.setAttribute("aria-expanded", "false");
    }
  });
  return badge;
}

export function appendOfficialBadge(target, profile) {
  const badge = createOfficialBadge(profile);
  if (badge && target) target.append(badge);
  return badge;
}
