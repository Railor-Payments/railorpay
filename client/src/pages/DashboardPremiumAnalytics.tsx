import { Page } from "@/components/desk/Page";
import { ExportReport, PaymentReport, ReportTools, usePaymentReport } from "@/components/desk/PaymentReport";
import { PremiumOffer, PremiumUsage, usePremiumVisit } from "@/components/desk/Premium";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";

export default function DashboardPremiumAnalytics() {
  const { isPremium } = useMerchantPremium();
  const report = usePaymentReport();
  usePremiumVisit(isPremium, "analytics", "premium_analytics");

  if (!isPremium) return <Page title="Premium analytics"><PremiumOffer title="See what each day brought in.">Premium analytics shows volume and platform fees by day, for any currency you accept.</PremiumOffer></Page>;
  return <Page title="Premium analytics" actions={<ExportReport report={report}/>}>
    <ReportTools report={report}/>
    <PaymentReport report={report} second="fees"/>
    <PremiumUsage isPremium/>
  </Page>;
}
