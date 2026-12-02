import { ExternalLink } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { DocumentKind } from './document-contracts'
import './zoho-books-link.css'

const booksOrigin = 'https://books.zoho.com'
const organizationId = '941141787'

export function ZohoBooksLink({
  kind,
  zohoDocumentId,
}: {
  kind: DocumentKind
  zohoDocumentId?: string | null
}) {
  // Books record IDs are decimal strings. Preserve all digits, including IDs beyond JS integer precision.
  if (!zohoDocumentId || !/^\d+$/.test(zohoDocumentId)) return null
  const module = kind === 'invoice' ? 'invoices' : 'creditnotes'

  return (
    <a
      href={`${booksOrigin}/app/${organizationId}#/${module}/${zohoDocumentId}`}
      className={buttonVariants({ size: 'compact', className: 'zoho-books-link' })}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      Open in Books
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  )
}
