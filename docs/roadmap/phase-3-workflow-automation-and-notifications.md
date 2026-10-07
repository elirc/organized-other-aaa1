# Phase 3 - Workflow Automation And Notifications

## Goal
Add realistic business-process complexity on top of the stable backend: event-driven automations, reminders, routing, and durable user notifications.

## Why This Phase Matters
Once Phase 1 and Phase 2 are in place, the codebase has safe internal writes and more mature access control. That is the right time to add more policy-driven behavior. Otherwise workflow automation just amplifies bugs.

## Existing Anchors
- `src/services/domainEventService.ts` already provides an internal event boundary.
- `src/lib/jobs/*` and `src/worker.ts` already provide async processing hooks.
- `src/services/leadService.ts`, `src/services/approvalService.ts`, and `src/services/activityService.ts` already express the kinds of business transitions that should trigger workflows.
- `src/services/teamService.ts` and `src/services/ownershipService.ts` already hold team and assignment logic that routing rules can build on.

## Phase Outcomes
- sales workflows can trigger follow-up actions from durable events
- users receive durable notifications for important state changes
- overdue reminders and escalation rules run asynchronously
- lead routing becomes a policy-owned backend workflow, not a UI guess

## Major Decision: Rule Engine Shape
Why it matters: automation rules can easily become a mini-platform with runaway complexity.

Options:
1. Hard-code every automation in services.
   - Pros: very simple initially.
   - Cons: each new workflow requires touching domain services and re-reviewing unrelated code.
2. Store arbitrary scripts.
   - Pros: flexible.
   - Cons: far too much complexity and risk for this codebase.
3. Use a constrained rule model with explicit triggers and action types.
   - Pros: expressive enough for CRM use cases and still reviewable.
   - Cons: requires schema and validation work.

Choice:
Use a constrained rule model: event trigger + filter conditions + typed actions.

## Planned Files
> **Outcome note (2026-10-06):** every file below exists in `src/` except `src/lib/jobs/workflowWorker.ts`. Rule evaluation landed inside `src/lib/jobs/outboxWorker.ts`, which imports `applyWorkflowRulesForEvent()` from `src/services/workflowRuleService.ts`. See `docs/learning/phase-3-workflow-automation-and-notifications.md` for the shipped flow.

Likely new files:
- `src/services/workflowRuleService.ts`
- `src/repositories/workflowRuleRepository.ts`
- `src/lib/jobs/workflowWorker.ts`
- `src/services/notificationService.ts`
- `src/repositories/notificationRepository.ts`
- `src/lib/jobs/reminderWorker.ts`

Likely touched existing files:
- `src/services/domainEventService.ts`
- `src/lib/jobs/outboxWorker.ts`
- `src/services/leadService.ts`
- `src/services/approvalService.ts`
- `src/services/activityService.ts`
- `src/services/ownershipService.ts`

## Planned PR Slices

### Slice 1 - Notification Core
- Add notification models and APIs.
- Persist unread/read state by user.
- Add notification listing endpoints for the app shell.

### Slice 2 - Reminder Scheduling
- Add due-date driven reminders for activities and approvals.
- Use the worker to process reminders without coupling them to requests.

### Slice 3 - Workflow Rules
- Define rule schema, validation, and repository helpers.
- Trigger rules from domain events emitted by lead creation, lead conversion, approval changes, and import completion.

### Slice 4 - Lead Routing
- Add routing policies based on team, territory, round-robin, or source.
- Route through `src/services/ownershipService.ts` so assignment rules remain centralized.

## Testing Plan
- rule evaluation tests
- idempotency tests for event-triggered workflows
- reminder scheduling tests
- notification visibility tests by user/team
- assignment rule tests that prove a routing policy cannot bypass tenant membership checks

## Reviewer Checklist
- Is every automation sourced from a durable trigger?
- Can the same event create duplicate follow-up actions on retry?
- Are notification recipients derived from tenant-scoped membership data?
- Does routing respect existing ownership and visibility rules?

## Senior Risks To Watch
- automation fan-out becoming impossible to trace
- notification spam without preference controls
- race conditions between assignment rules and manual reassignment
- coupling workflow execution directly to request latency
