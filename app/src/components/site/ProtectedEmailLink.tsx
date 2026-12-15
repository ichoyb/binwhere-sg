import React from 'react';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface ProtectedEmailLinkProps {
  email: string;
  label?: string;
  className?: string;
}

/**
 * Wraps mailto links in Cloudflare's official email_off directive so Cloudflare
 * Email Address Obfuscation does not rewrite them into /cdn-cgi/l/email-protection
 * links that 404 for search crawlers.
 */
export function ProtectedEmailLink({ email, label, className }: ProtectedEmailLinkProps) {
  const safeEmail = escapeHtml(email);
  const safeLabel = escapeHtml(label ?? email);
  const classAttr = className ? ` class="${escapeHtml(className)}"` : '';
  const html = `<!--email_off--><a${classAttr} href="mailto:${safeEmail}">${safeLabel}</a><!--/email_off-->`;

  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
