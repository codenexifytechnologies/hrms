// Org chart "focus" view, Microsoft Teams style: the chosen person's chain of managers above, the person in the middle,
// their direct reports below. Click anyone to re-centre; the address keeps #emp-<id> so the view can be shared or reloaded.
(() => {
    const start = () => {
        const host = document.getElementById('orgFocus');
        const dataEl = document.getElementById('orgData');
        if (!host || !dataEl) return;
        const roots = JSON.parse(dataEl.textContent || '[]');
        const company = host.dataset.company || 'Company';
        const byId = new Map(), parent = new Map();
        const walk = (ns, p) => ns.forEach(n => { byId.set(n.id, n); parent.set(n.id, p); walk(n.reports || [], n); });
        walk(roots, null);
        const team = n => (n.reports || []).reduce((s, r) => s + 1 + team(r), 0);
        const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const initials = name => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
        const colors = ['#1F5EFF', '#7C4DFF', '#00A389', '#F28C28', '#E0457B', '#0EA5E9'];
        const tint = id => colors[id % colors.length];
        const card = (n, kind) => `
            <button type="button" class="of-card of-${kind}" data-id="${n.id}" aria-label="${esc(n.name)}${n.designation ? ', ' + esc(n.designation) : ''}">
                <span class="of-avatar" style="background:${tint(n.id)}">${esc(initials(n.name))}</span>
                <span class="of-text"><span class="of-name">${esc(n.name)}</span>
                <span class="of-role">${esc(n.designation || 'No designation')}</span>
                ${kind === 'focus' ? `<span class="of-meta">${n.department ? `<span class="oc-chip"><i class="bi bi-diagram-2"></i>${esc(n.department)}</span>` : ''}<span class="oc-chip">${esc(n.code)}</span></span>` : ''}</span>
                ${kind !== 'focus' && (n.reports || []).length ? `<span class="of-count" title="${n.reports.length} direct report(s)">${n.reports.length}</span>` : ''}
            </button>`;

        const render = id => {
            const n = byId.get(id);
            if (!n) { renderTop(); return; }
            const chain = [];
            for (let p = parent.get(n.id); p; p = parent.get(p.id)) chain.unshift(p);
            const reports = n.reports || [];
            host.innerHTML = `
                <div class="of-chain">
                    <button type="button" class="of-company" data-id="0"><i class="bi bi-buildings"></i>${esc(company)}</button>
                    ${chain.map(m => `<span class="of-line"></span>${card(m, 'manager')}`).join('')}
                    <span class="of-line"></span>
                </div>
                ${card(n, 'focus')}
                <div class="of-actions">
                    <a class="btn btn-sm btn-soft" href="/org/employees/details/${n.id}"><i class="bi bi-person-vcard me-1"></i>Open profile</a>
                    ${parent.get(n.id) ? `<button type="button" class="btn btn-sm btn-soft" data-id="${parent.get(n.id).id}"><i class="bi bi-arrow-up me-1"></i>Up to manager</button>` : ''}
                </div>
                ${reports.length ? `
                    <div class="of-section"><span>${reports.length} direct report${reports.length === 1 ? '' : 's'} · ${team(n)} in total</span></div>
                    <div class="of-grid">${reports.map(r => card(r, 'report')).join('')}</div>`
                    : `<div class="of-section"><span>No direct reports</span></div>`}`;
            if (location.hash !== `#emp-${n.id}`) history.replaceState(null, '', `#emp-${n.id}`);
        };
        // Company level: everyone without a manager, like the top of the Teams org view.
        const renderTop = () => {
            host.innerHTML = `
                <div class="of-card of-focus of-root"><span class="of-avatar"><i class="bi bi-buildings"></i></span>
                    <span class="of-text"><span class="of-name">${esc(company)}</span><span class="of-role">${byId.size} people</span></span></div>
                <div class="of-section"><span>Top level · ${roots.length}</span></div>
                <div class="of-grid">${roots.map(r => card(r, 'report')).join('')}</div>`;
            if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        };
        host.addEventListener('click', e => {
            const b = e.target.closest('[data-id]'); if (!b) return;
            const id = +b.dataset.id;
            id ? render(id) : renderTop();
            host.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        // Search box: pick a person to focus.
        const input = document.getElementById('orgFocusSearch'), list = document.getElementById('orgFocusResults');
        input?.addEventListener('input', () => {
            const q = input.value.trim().toLowerCase();
            if (q.length < 2) { list.innerHTML = ''; list.hidden = true; return; }
            const hits = [...byId.values()].filter(n => [n.name, n.designation, n.department, n.code].some(s => s && s.toLowerCase().includes(q))).slice(0, 8);
            list.innerHTML = hits.length ? hits.map(n => `<button type="button" class="list-group-item list-group-item-action" data-pick="${n.id}"><span class="fw-semibold">${esc(n.name)}</span> <span class="small text-muted">${esc(n.designation || '')}</span></button>`).join('')
                : '<div class="list-group-item small text-muted">No match</div>';
            list.hidden = false;
        });
        list?.addEventListener('click', e => {
            const b = e.target.closest('[data-pick]'); if (!b) return;
            render(+b.dataset.pick); list.hidden = true; input.value = '';
        });
        document.addEventListener('click', e => { if (list && !e.target.closest('.of-search')) list.hidden = true; });

        const fromHash = +(location.hash.match(/^#emp-(\d+)$/)?.[1] ?? 0);
        // Default: the person at the top (the most senior manager when there is one clear head), else the company level.
        const defaultId = fromHash || (roots.length === 1 ? roots[0].id : 0);
        defaultId ? render(defaultId) : renderTop();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
