<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Keep calculator defaults, limits and financial formulas in `src/lib/sqv.ts`; both consultant and public slides must use them so saved meetings calculate consistently.
- Persist calculator scenarios in the meeting JSON; derive subscription totals from plan and additional-store catalog prices when the consultant selects them.
- Public slide navigation is local to each viewer and never writes to the meeting; polling updates content without overriding the viewer's selected slide.
- Consume fire-and-forget data requests through `runBackground` so lazy thenables execute and failures are handled.
- Unit marketplace prices follow the menu price until explicitly edited; persist the independence flag with the calculator JSON to preserve saved scenarios.
- Share presentation URLs with the existing private token followed by a restaurant slug; both public URL forms use PublicPresentation so existing links remain valid without weakening token security.
- Keep presentation-link lifetime and WhatsApp URL logic in src/lib/presentation-link.ts; conclusion starts a fresh lifetime and expired links require explicit consultant reactivation.
- Use the shared PlanComparison and ExtraCatalog for pricing previews and slides, reading validated catalog data rather than hardcoded prices; this keeps public and consultant pricing aligned.
- Treat billing-period selection as local display state; show stored quarterly amounts and preserve the meeting's monthly calculator and multi-NIF budget.
- Keep physical locations separate from per-location virtual brands in discovery and calculator JSON; charge QR/reservations per physical location and Multi per additional storefront.
- Resolve discovery topics from module titles as well as canonical IDs; admin-created modules have generated IDs and must still trigger gates and skip rules.
- Exclude internal setup discount codes/percentages from public RPC payloads and sanitize commercial clauses at the boundary; public screens only receive the final setup amount.
- Build default decks from all active library modules in sort order; normalize selected decks to the same order so planning and both viewers stay aligned.
- Store editable public response metadata with business structure; serialize debounced token-authorized saves and lock edits only after confirmed adherence to prevent stale writes and unauthorized changes.
- The business editor collects counts only (points of sale, physical restaurants, virtual brands) via the composition helpers in `src/lib/discovery.ts`; charges stay in the shared calculator.
- Keep proposal wording and pluralization in the label helpers of `src/lib/sqv.ts` so the budget slide and the PDF never diverge.
- Validate logo uploads centrally and isolate each consultant's files by their authenticated user folder; sharing requires a permitted public logos bucket.
- Compute the strategy delivery fee independently in `sqv.ts`; preserve the stored full proposal monthly amount and use service allocations only in their own comparisons.
- Keep current-service answers under canonical topic keys in discovery JSON and reuse the CurrentServices screen for the public link and the consultant so token autosave remains the single public save path; module slides carry no questions.
- Derive the current-services slide in `discoveryDeck` before the first Reservas/QR Code module instead of storing it; module skipping, budget locations and comparisons follow the service helpers in `journey.ts`.
- Resolve how a current-service amount is read (per physical restaurant or whole business) in `serviceCostBasis` in `sqv.ts`; a stored basis overrides the provider default so consultant corrections persist.
- Generate the budget PDF in the browser from `budgetDocument` in `src/lib/budget-pdf.ts`, which reuses the shared budget calculation and the official SQV logo asset; load the PDF library only on click so server rendering never evaluates it.
- Keep the consultant's contact details and meeting-booking URL as constants in `src/lib/presentation-link.ts`; the budget slide and the PDF read them from there.
- Gate strategy benefit claims in the presentation using shared calculator results; never claim customer savings or preserved receipts when the current scenario contradicts them.
- Resolve the plan in force with `planChoice` in `src/lib/journey.ts` for both viewers: the lead's choice lives in the discovery answers (token autosave) and is void once the consultant changes the meeting plan; per-plan rules stay in `sqv.ts`.
- Resolve simulator inputs with `applyLeadNumbers` in `sqv.ts` for both viewers: the lead's numbers stay in discovery answers and override the meeting calculator only on display, preserving the consultant's stored estimates.
- Derive the own-numbers slide in `discoveryDeck` (before "Decida com números", else before the first simulator); it is never stored and never gates navigation.
- Per service, discovery answers hold three facts (uses today, wants to see, in quote), resolved only via `journey.ts` helpers; seeing a module never changes the budget, and `planChoice` flags a lead-chosen S2 upgraded to S3.
- Keep CRM stage mapping and timing rules in `pipeline.ts` and reuse `moveLead` for board transitions; shared rules preserve the cold-outreach cycle and activity history.
- Use `proposalMeeting` to resolve the original presentation in CRM views; editing a lead must preserve its first shared link.
- Charge QR Code and the reservations add-on once per NIF in `computeConfiguredBudget`; resolve which plans bundle reservations only through `reservationsBundled` so every viewer and the PDF agree.

- Keep Clone alert aggregation in `src/lib/clone-alerts.ts` and use `proposalConversationsQ` for dashboard and priorities; pending questions must survive other activity and only resolve after a successful human reply.
- Link Clone alerts with a conversation search parameter and the chat anchor so older unresolved threads remain reachable.
