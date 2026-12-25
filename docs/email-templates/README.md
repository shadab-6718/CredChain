# CredChain email templates

## Credential issued

File: `credential-issued.html`

Subject: Your {{credential_name}} credential is ready to accept

Preview text: A new credential is ready for you to review and accept.

## Verification request

File: `verification-request.html`

Subject: {{verifier_name}} requested access to your credential

Preview text: A verifier has requested access to your credential.

## Template fields

| Field | Value |
| --- | --- |
| `{{holder_name}}` | Holder’s display name |
| `{{credential_name}}` | Credential title |
| `{{issuer_name}}` | Issuing organization’s name |
| `{{verifier_name}}` | Requesting organization’s name |
| `{{access_scope}}` | Clear description of the requested data and duration, if applicable |
| `{{accept_url}}` | Authenticated credential review page |
| `{{grant_url}}` | Authenticated access request review page |
| `{{revoke_url}}` | Authenticated existing-access review page |
| `{{support_email}}` | CredChain support address |

Replace placeholders using your email service’s template engine. HTML-escape text values and attribute-escape validated HTTPS URLs. Use trusted CredChain domains for action links.

Links should open a review page after authentication. Require an explicit confirmation in the app before accepting a credential, granting access, or revoking access. Email scanners may open links automatically.

Show the revoke link only when the verifier already has access. For a new request without existing access, hide that paragraph or replace it with a link to a separate decline review page.

The layouts use inline styles and tables for email compatibility. Test with your email provider and target mail clients before sending at scale.
