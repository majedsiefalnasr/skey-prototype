// Markup for the Background effects card in Profile, Appearance.
// shell/background-effects.js binds and syncs it.
import {BACKGROUND_EFFECTS, BACKGROUND_PLACES, EFFECT_LABELS, PLACE_LABELS} from '../../core/background-effects.js'
import {renderToggle} from '../../components/toggle.js'

const OPTION_CLASS = 'dcard appearance-option-card [border:1.5px_solid_var(--line)] [border-radius:var(--ds-radius-large)] [padding:var(--ds-space-150)] text-start flex flex-col [gap:var(--ds-space-100)] disabled:cursor-not-allowed disabled:opacity-60'

const text = (value, className = '') => `<span${className ? ` class="${className}"` : ''} data-i18n="${value}">${value}</span>`

const effectCard = effect => `<button type="button" class="${OPTION_CLASS}" role="radio" aria-checked="false" data-fx-effect="${effect}">
  <canvas class="fx-preview" data-fx-preview="${effect}" aria-hidden="true"></canvas>
  <span class="appearance-option-label"><span class="theme-choice-radio" aria-hidden="true"></span>${effect === 'ascii' ? '<span class="t">ASCII</span>' : text(EFFECT_LABELS[effect], 't')}</span>
</button>`

const toggle = (key, label) => renderToggle({
  id: `appearance-fx-${key}`,
  label,
  labelAttributes: `data-i18n="${label}"`,
  attributes: `data-fx-switch="${key}"`,
})

export function renderBackgroundEffectsFields() {
  return `<div class="flex flex-col gap-3">
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Effect" data-i18n-aria-label="Effect" data-fx-effects>${BACKGROUND_EFFECTS.map(effectCard).join('')}</div>
    <div class="grid gap-1">
      ${toggle('master', 'Show background effects')}
      <small class="block text-xs text-muted" data-i18n="Turns the effects on or off in every place below.">Turns the effects on or off in every place below.</small>
      ${BACKGROUND_PLACES.map(place => toggle(place, PLACE_LABELS[place])).join('')}
    </div>
    <label class="grid gap-1.5 text-body font-semibold" for="appearance-fx-opacity">
      <span class="flex justify-between gap-2">${text('Opacity')}<span class="text-muted tabular-nums" data-fx-opacity-value></span></span>
      <input type="range" id="appearance-fx-opacity" class="w-full cursor-pointer accent-[var(--accent)]" data-fx-opacity min="0.05" max="1" step="0.05">
    </label>
    <div class="flex flex-col gap-1.5">
      <strong class="text-body text-ink" data-i18n="Background image (replaces shapes)">Background image (replaces shapes)</strong>
      <small class="block text-xs text-muted" data-i18n="PNG, JPG, or WebP · Max 2 MB · 100×100 to 2560×2560 px">PNG, JPG, or WebP · Max 2 MB · 100×100 to 2560×2560 px</small>
      <div class="flex flex-wrap items-center gap-2">
        <input type="file" accept="image/png,image/jpeg,image/webp" data-fx-image-input hidden>
        <img class="h-10 w-14 flex-none rounded-md border border-line object-cover" data-fx-image-thumb alt="" hidden>
        <span class="min-w-0 flex-1 truncate text-xs text-muted" dir="auto" data-fx-image-meta hidden></span>
        <button type="button" class="lbtn out" data-fx-image-choose data-i18n="Choose image">Choose image</button>
        <button type="button" class="lbtn out" data-fx-image-remove data-i18n="Remove" hidden>Remove</button>
      </div>
      <p class="m-0 text-xs [color:var(--danger)]" role="alert" data-fx-image-error hidden></p>
    </div>
    <p class="m-0 text-xs text-muted" role="status" data-fx-motion-note></p>
  </div>`
}
