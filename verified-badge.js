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
  if (!target || !profile?.is_owner) return null;
  const existing = target.querySelector?.(".official-mv-badge");
  if (existing) return existing;
  const badge = createOfficialBadge(profile);
  if (badge) target.append(badge);
  return badge;
}

export async function startOwnerMentionBadges(supabase) {
  try {
    const { data: owner, error } = await supabase.from("author_directory")
      .select("handle,is_owner").eq("is_owner", true).maybeSingle();
    if (error || !owner?.is_owner || !owner.handle) return null;

    const escaped = owner.handle.replace(/[.*+?^${}()|[\]\\]/g, "\\export function appendOfficialBadge(target, profile) {
  const badge = createOfficialBadge(profile);
  if (badge && target) target.append(badge);
  return badge;
}");
    const mentionPattern = new RegExp("(^|[^A-Za-z0-9_])(@?" + escaped + ")(?=$|[^A-Za-z0-9_])", "gi");

    const scan = (root) => {
      if (!root || !document.body) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) {
        const parent = node.parentElement;
        if (!parent || parent.closest("script,style,textarea,input,button,select,option,a,.official-owner-mention")
          || parent.querySelector?.(".official-mv-badge")) continue;
        const value = node.nodeValue || "";
        mentionPattern.lastIndex = 0;
        if (!mentionPattern.test(value)) continue;
        mentionPattern.lastIndex = 0;
        const fragment = document.createDocumentFragment();
        let cursor = 0;
        for (const match of value.matchAll(mentionPattern)) {
          const start = match.index + match[1].length;
          const end = start + match[2].length;
          if (start > cursor) fragment.append(document.createTextNode(value.slice(cursor, start)));
          const mention = document.createElement("span");
          mention.className = "official-owner-mention";
          mention.append(document.createTextNode(value.slice(start, end)));
          appendOfficialBadge(mention, owner);
          fragment.append(mention);
          cursor = end;
        }
        if (cursor < value.length) fragment.append(document.createTextNode(value.slice(cursor)));
        node.parentNode?.replaceChild(fragment, node);
      }
    };

    scan(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const added of record.addedNodes) {
          if (added.nodeType === Node.TEXT_NODE) scan(added.parentElement);
          else if (added.nodeType === Node.ELEMENT_NODE) scan(added);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return observer;
  } catch (error) {
    console.warn("MOD VAULT owner badge could not be applied:", error);
    return null;
  }
}
