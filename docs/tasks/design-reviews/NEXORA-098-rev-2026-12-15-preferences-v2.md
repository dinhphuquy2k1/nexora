# NEXORA-098 · Workspace assurance correction

Task ID: NEXORA-098
Plan revision: rev-2026-12-15-preferences-v2
Reviewed baseline: e39f149fea4d6774aa18166040b38086f0485187
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## Delta from v1

Independent review identified that v1 would reject an active legacy ADMIN
password session on an ordinary Workspace route. SPEC §6 and the WP3 brief
preserve the existing session policy. Backend Architecture explicitly allows
ordinary Workspace access for a valid legacy session and reserves MFA assurance
for administrative routes. Preferences is owner-scoped Workspace data. It does
not grant administrative authority. The adapter rechecks the same active actor,
exact session and expiry after the user lock without requiring higher assurance.
The global administrative boundary and ADMIN MFA login policy stay unchanged.

Keep all other v1 requirements and design decisions. Exact-cookie logout still
serializes via the existing user row lock. Preference scope continues to use
actor ID and preserves 404 for foreign/missing records. Evaluate expiry after
waiting using the database clock. Retain the immutable v1 snapshot.

## Reuse and evidence

Reuse Identity session eligibility and the existing ADMIN boundary. Do not
copy ADMIN-specific permission checks into Preferences. Verify a genuine legacy
ADMIN session can access its own preferences and receives 404 for another
owner's record. Verify normal ADMIN sessions, revoked/expired/disabled actor
handling and the existing ADMIN boundary tests. Repeat exact-head quality and
independent review. Backend and API Contract own the corrected statements.
