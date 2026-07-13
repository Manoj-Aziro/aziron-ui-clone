import ContractExpirationReport from '@/components/invoice/reports/ContractExpirationReport';

export default function CustomerMsaReport() {
  return (
    <ContractExpirationReport
      reportType="customer"
      title="Customer MSA Report"
      description="Track active customers by MSA end date and act quickly on upcoming expirations."
    />
  );
}
