# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS in `frontend/index.html`, served by nginx (no build step). The page talks to a FastAPI backend under `/api`. Delegated: chosen to keep the frontend trivial so the DevOps pipeline stays the focus.

## Users

Primary: examiners and classmates watching a live DevOps course demo, usually on a projector or a laptop screen, for a few minutes. Secondary: the student team itself, adding tasks during the demo to show the system working.

## Product Purpose

Duly is a small task tracker (name chosen by Claude; the user delegated naming): add a task with an optional due date, tick it done, delete it. Each new task is handed through a Redis queue to a background worker that sends a reminder for it. The app exists to give a DevOps pipeline (Docker, Kubernetes, GitHub Actions, Docker Hub, Terraform/Ansible on AWS EC2, Playwright, Prometheus/Grafana/Loki, SonarQube, Trivy) something real to build, deploy, test and monitor. Success: in the demo, a viewer sees a task added and, seconds later, sees the worker's reminder land, so the background system is visible.

## Positioning

Unlike a plain to-do list, Duly makes its background worker visible: every task shows whether its reminder has been sent, so the asynchronous queue-and-worker architecture is observable from the UI.

## Operating Context

Shown live during a project demo, alongside GitHub Actions pipeline runs and a Grafana dashboard. Data is whatever the team types during the demo; the page polls the API every 5 seconds.

## Capabilities and Constraints

- API: list, create (title 1-200 chars, optional due date), mark done/undone, delete. Fields per task: id, title, due_at, done, reminded.
- "Reminder sent" is the worker's only visible output; it is a log line on the server, not a real email.
- No accounts, no login, no multi-user features, no categories or tags.
- Must work without external network beyond optional web fonts.

## Brand Commitments

None binding. The user asked for a modern, aesthetically pleasing look and wants to approve a mockup before it is built.

## Evidence on Hand

No real users, metrics or testimonials. Do not invent any.

## Product Principles

1. Make the background worker visible: a task's reminder state matters as much as its done state.
2. Readable from the back of a room: large enough type and clear states for a projector.
3. One job per screen: add, review and finish tasks; nothing else.
