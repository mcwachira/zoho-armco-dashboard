import { useQuery } from '@tanstack/react-query'
import { apiMode, getCurrentReceiptState } from '@/lib/api/client'
import { g03ReceiptIntegration, receiptStateSchema } from './device-contracts'

export function useReceiptState(polling = true) {
  return useQuery({
    queryKey: ['g03-receipt-state'],
    queryFn: ({ signal }) => getCurrentReceiptState(receiptStateSchema, signal),
    enabled: g03ReceiptIntegration.monitoringAvailable && apiMode === 'api',
    refetchInterval: g03ReceiptIntegration.monitoringAvailable && polling ? 15_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    staleTime: 0,
  })
}
