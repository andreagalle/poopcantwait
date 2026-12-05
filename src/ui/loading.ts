import type { Quality } from '../assets/quality';

import './loading.css';

/** While the models download: which town is coming and how much of it is here, at the bottom of the screen. */
export class LoadingNote {
    private readonly el: HTMLElement;
    private readonly label: string;

    constructor(parent: HTMLElement, quality: Quality) {
        this.label = quality === 'hd' ? 'Loading the realistic town (HD)' : 'Loading the felt town';
        this.el = document.createElement('p');
        this.el.className = 'loading-note';
        this.el.setAttribute('role', 'status');
        this.el.textContent = `${this.label}…`;
        parent.append(this.el);
    }

    /** `share` loaded so far, from 0 to 1. */
    update(share: number): void {
        this.el.textContent = `${this.label}… ${Math.round(share * 100)}%`;
    }

    dispose(): void {
        this.el.remove();
    }
}
