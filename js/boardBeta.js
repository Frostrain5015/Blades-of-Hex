const key = 'boh.boardReliefBeta';
let enabled = false;
try { enabled = localStorage.getItem(key) === '1'; } catch { /* private browsing */ }
export const boardBetaEnabled = () => enabled;

if (typeof customElements !== 'undefined') {
    customElements.define('board-beta', class extends HTMLElement {
        connectedCallback() {
            if (this.shadowRoot) return;
            const root = this.attachShadow({mode:'open'});
            root.innerHTML = `<style>
                label{display:inline-flex;align-items:center;gap:6px;cursor:pointer;font:600 14px/1.5 system-ui;white-space:nowrap}
                input{accent-color:#b78a43;width:16px;height:16px;margin:0}
                small{border:1px solid currentColor;border-radius:4px;padding:0 4px;font-size:10px}
            </style><label><input type="checkbox">新版棋盘 <small>Beta</small></label>`;
            const input = root.querySelector('input');
            input.checked = enabled;
            input.onchange = () => {
                enabled = input.checked;
                try { localStorage.setItem(key, enabled ? '1' : '0'); } catch { /* current page only */ }
                for (const el of document.querySelectorAll('board-beta')) {
                    el.shadowRoot.querySelector('input').checked = enabled;
                }
            };
        }
    });
}
