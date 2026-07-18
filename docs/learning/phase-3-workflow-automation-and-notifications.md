# Phase 3 - Workflow Automation And Notifications

This phase adds asynchronous business process behavior on top of durable domain events. The product effect is "automation." The architectural effect is more important: the system now reacts to previously-written facts instead of trying to do everything inline in the original request.

## What changed

1. Workflow rules are stored in [src/repositories/workflowRuleRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/workflowRuleRepository.ts) and managed by [src/services/workflowRuleService.ts](C:/Users/Owner/Desktop/aaa1/src/services/workflowRuleService.ts).
2. Notifications are persisted through [src/repositories/notificationRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/notificationRepository.ts) and exposed through [src/services/notificationService.ts](C:/Users/Owner/Desktop/aaa1/src/services/notificationService.ts).
3. The outbox worker in [src/lib/jobs/outboxWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/outboxWorker.ts) now runs `applyWorkflowRulesForEvent()` before creating webhook deliveries.
4. The worker loop in [src/worker.ts](C:/Users/Owner/Desktop/aaa1/src/worker.ts) now also runs [src/lib/jobs/reminderWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/reminderWorker.ts).

## Read this flow first

Flow: lead created -> outbox event -> workflow notification
1. [src/services/leadService.ts](C:/Users/Owner/Desktop/aaa1/src/services/leadService.ts) - `createLead()` writes the lead, audit row, outbox row, and search doc in one transaction.
2. [src/services/domainEventService.ts](C:/Users/Owner/Desktop/aaa1/src/services/domainEventService.ts) - `emitDomainEvent()` writes a `DomainEvent`.
3. [src/lib/jobs/outboxWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/outboxWorker.ts) - `processPendingDomainEvents()` claims the pending event.
4. [src/services/workflowRuleService.ts](C:/Users/Owner/Desktop/aaa1/src/services/workflowRuleService.ts) - `applyWorkflowRulesForEvent()` loads tenant rules and evaluates filters.
5. [src/services/notificationService.ts](C:/Users/Owner/Desktop/aaa1/src/services/notificationService.ts) - `createWorkflowNotification()` persists the notification row.
6. [src/repositories/notificationRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/notificationRepository.ts) - `createNotification()` stores the durable user-facing artifact.

## Why this phase matters

### Durable trigger first, side effect second
The key read is [src/lib/jobs/outboxWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/outboxWorker.ts). Automation is not fired directly from a request handler. It is fired from a durable event row that can be retried or claimed by exactly one worker pass.

That design is the bridge from CRUD app to real SaaS backend.

### Rule matching stays intentionally boring
In [src/services/workflowRuleService.ts](C:/Users/Owner/Desktop/aaa1/src/services/workflowRuleService.ts), `matchesWorkflowRule()` only supports:
- aggregate type match
- exact `payloadEquals` matching

That is a deliberate quality choice. Juniors often want to jump straight to fully dynamic automation scripting. Stronger engineers notice that every step toward "more expressive" makes correctness, auditability, and testing worse.

### Notification reads are user-owned state
Look at `markNotificationRead()` in [src/repositories/notificationRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/notificationRepository.ts). The write guard includes:
- `tenantId`
- `userId`
- `readAt: null`

That is tiny, but it is the sort of tiny thing that prevents one user from toggling another user’s notification state by guessing IDs.

## Files to read in order

1. [src/lib/jobs/outboxWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/outboxWorker.ts)  
   Why: this is the handoff point from domain events to automation and webhooks.

2. [src/services/workflowRuleService.ts](C:/Users/Owner/Desktop/aaa1/src/services/workflowRuleService.ts)  
   Why: this is where rule filters, templates, user targeting, and side-effect branching live.

3. [src/repositories/workflowRuleRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/workflowRuleRepository.ts)  
   Why: shows that rules are tenant configuration, not global app config.

4. [src/lib/jobs/reminderWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/reminderWorker.ts)  
   Why: time-based reminders are a separate workflow from outbox-driven domain events.

5. [src/services/notificationService.ts](C:/Users/Owner/Desktop/aaa1/src/services/notificationService.ts)  
   Why: separates notification persistence from notification policy.

## What juniors usually miss here

1. They put automation inside the original route handler, so retries become chaotic.
2. They treat notifications as ephemeral UI state instead of durable backend state.
3. They forget that static workflow recipients still need tenant membership validation.

## What mid-level engineers should notice

1. `applyWorkflowRulesForEvent()` in [src/services/workflowRuleService.ts](C:/Users/Owner/Desktop/aaa1/src/services/workflowRuleService.ts) is pure enough to test but still owns real tenant checks.
2. [src/lib/jobs/reminderWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/reminderWorker.ts) marks reminder state after notification creation, which is a conscious idempotency tradeoff.

## What seniors worry about

1. Event fan-out can double-send work if claiming is not right.
2. Automation languages get out of control quickly.
3. Time-based reminders and domain-event rules should not silently drift into separate policy systems.

## Review checklist

1. Verify [src/lib/jobs/outboxWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/outboxWorker.ts) only processes claimed events.
2. Verify [src/services/workflowRuleService.ts](C:/Users/Owner/Desktop/aaa1/src/services/workflowRuleService.ts) validates tenant membership for static users.
3. Verify [src/repositories/notificationRepository.ts](C:/Users/Owner/Desktop/aaa1/src/repositories/notificationRepository.ts) scopes reads and writes by both tenant and user.
4. Verify [src/lib/jobs/reminderWorker.ts](C:/Users/Owner/Desktop/aaa1/src/lib/jobs/reminderWorker.ts) cannot permanently skip reminders after a crash.
