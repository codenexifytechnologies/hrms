// Hierarchy trees (org chart, organization structure): collapse/expand, search, zoom. Wired to every .tree-toolbar[data-tree].
(() => {
    const init = bar => {
        const host = document.getElementById(bar.dataset.tree);
        if (!host) return;
        const scaleEl = host.querySelector('.tree-scale'), canvas = host.querySelector('.tree-canvas');
        const status = bar.querySelector('[data-tree-status]');
        let zoom = 1, timer;
        const setZoom = z => { zoom = Math.min(1.5, Math.max(.35, z)); if (scaleEl) scaleEl.style.transform = `scale(${zoom})`; };
        const fit = () => {
            if (!scaleEl || !canvas || innerWidth < 768) return;
            scaleEl.style.transform = 'none';
            const w = scaleEl.scrollWidth, cw = canvas.clientWidth - 16;
            setZoom(w > cw ? cw / w : 1);
        };
        host.addEventListener('click', e => {
            const t = e.target.closest('.oc-toggle'); if (!t) return;
            const li = t.closest('li'); li.classList.toggle('collapsed');
            t.setAttribute('aria-expanded', String(!li.classList.contains('collapsed')));
        });
        const all = open => host.querySelectorAll('.oc-tree li').forEach(li => { if (li.querySelector(':scope > ul')) li.classList.toggle('collapsed', !open); });
        bar.addEventListener('click', e => {
            const a = e.target.closest('[data-tree-act]')?.dataset.treeAct; if (!a) return;
            if (a === 'expand') { all(true); fit(); }
            else if (a === 'collapse') { all(false); host.querySelectorAll('.oc-tree > li').forEach(li => li.classList.remove('collapsed')); fit(); }
            else if (a === 'in') setZoom(zoom + .1);
            else if (a === 'out') setZoom(zoom - .1);
            else fit();
        });
        bar.querySelector('[data-tree-search]')?.addEventListener('input', e => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const q = e.target.value.trim().toLowerCase();
                let hits = 0, first = null;
                host.querySelectorAll('.oc-node').forEach(n => {
                    const hit = q.length > 1 && n.textContent.toLowerCase().includes(q);
                    n.classList.toggle('match', hit);
                    if (!hit) return;
                    hits++; first ??= n;
                    for (let li = n.closest('li')?.parentElement?.closest('li'); li; li = li.parentElement?.closest('li')) li.classList.remove('collapsed');
                });
                if (status) status.textContent = q.length > 1 ? (hits ? `${hits} found` : 'No match') : '';
                first?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
            }, 200);
        });
        // Large trees start with deeper levels folded so the first screen stays readable.
        if (host.querySelectorAll('.oc-node').length > 25)
            host.querySelectorAll('.oc-tree li[data-depth]').forEach(li => { if (+li.dataset.depth >= 2 && li.querySelector(':scope > ul')) li.classList.add('collapsed'); });
        host.querySelectorAll('.oc-toggle').forEach(t => t.setAttribute('aria-expanded', String(!t.closest('li').classList.contains('collapsed'))));
        requestAnimationFrame(fit);
        addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(fit, 150); });
        // Trees inside a hidden tab measure 0 wide; fit again when the tab is shown.
        document.addEventListener('shown.bs.tab', fit);
    };
    const start = () => document.querySelectorAll('.tree-toolbar[data-tree]').forEach(init);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
