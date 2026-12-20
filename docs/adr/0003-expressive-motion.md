# 0003. Expressive motion is opt-in with a runtime fallback

- Status: Accepted
- Date: 2026-12-19
- Decision: [#209](https://github.com/majedsiefalnasr/skey-prototype/issues/209#issuecomment-7865687604), [#232](https://github.com/majedsiefalnasr/skey-prototype/issues/232#issuecomment-7870660012)
- Layout: [#209](https://github.com/majedsiefalnasr/skey-prototype/issues/209#issuecomment-7865935484)
- Fallback message placement (status line under the cards): [#209](https://github.com/majedsiefalnasr/skey-prototype/issues/209#issuecomment-7866926208)

## Context

Advanced feedback should not change routine Full motion or undo a user's saved preference when performance drops.

## Decision

Keep the existing per-device `skey-motion` preference and add `expressive`. Automatic never resolves to Expressive. Explicit preferences override the OS. Preserve `data-motion` as `reduced` or `full`; advanced effects require `data-motion-level="expressive"`.

Use animation-frame gaps rather than device specifications or long tasks. While an advanced effect is active, three visible gaps greater than 50ms within a rolling 1000ms window activate a session-local fallback to Full. Ignore hidden-tab intervals and reset sampling on visibility changes. Reload or explicit reselection retries Expressive. The stored preference does not change.

The effect owner starts sampling with `watchAdvancedMotion()` and invokes its returned cleanup when the effect finishes or is interrupted. Toast icon cues share one reference-counted watch across concurrent Toasts and clean up on `animationend`, `animationcancel`, early dismiss, fallback, or effective motion-level changes. Starting another watch replaces the previous one. Effects must also honor changes to the effective level; #209 itself introduces no advanced effect, while #213, #232 and #238 opt into this contract. #238 uses the ADS 600ms ceiling for its Quiet response-local completion wave.

Use the ADS duration scale and preserve existing component easings. Preserve approved Reduced fades, spinner exception and the existing ordinary Full behavior; New Full motion stays within 600ms. The pre-existing 1100ms customer display Ready pulse (`customer-display-fresh`) predates this ceiling and is unchanged; the owner decides whether to list it as an exception or fix it in a separate ticket. The approved 980ms glass wave and 720ms success bounce are Expressive duration exceptions. The 980ms glass wave applies to the confirmed POS payment panel (#213); the 720ms success bounce also applies to the confirmed Toast icon cue (#232).

## Alternatives

- Long-task sampling, or either signal: rejected because frame gaps measure the smoothness users see, without depending on browser instrumentation.
- Device specifications: rejected because they do not show actual performance. No additional duration exception or artificial wait is approved.

## Consequences

Existing Full-only consumers continue to work in Expressive and during fallback. Appearance displays the saved choice and the effective fallback. Frame sampling is bounded to an advanced effect, not a permanent background monitor. Actual performance on representative hardware must be measured when the effects are implemented; simulated frame timings only verify the fallback contract.
