import { ExternalLink } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { DocumentKind } from './document-contracts'

const booksOrigin = 'https://books.zoho.com'
const organizationId = '941141787'

export function ZohoBooksLink({
  kind,
  zohoDocumentId,
  iconOnly = false,
}: {
  kind: DocumentKind
  zohoDocumentId?: string | null
  iconOnly?: boolean
}) {
  // Books record IDs are decimal strings. Preserve all digits, including IDs beyond JS integer precision.
  if (!zohoDocumentId || !/^\d+$/.test(zohoDocumentId)) return null
  const module = kind === 'invoice' ? 'invoices' : 'creditnotes'
  const label = 'Open in Zoho Books'

  return (
    <a
      href={`${booksOrigin}/app/${organizationId}#/${module}/${zohoDocumentId}`}
      className={iconOnly ? 'icon-button' : buttonVariants({ size: 'compact' })}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {!iconOnly && label}
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  )
}
