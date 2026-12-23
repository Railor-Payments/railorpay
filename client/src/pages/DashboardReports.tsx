import { Page } from "@/components/desk/Page";
import { ExportReport, PaymentReport, ReportTools, usePaymentReport } from "@/components/desk/PaymentReport";

export default function DashboardReports() {
  const report = usePaymentReport();
  return <Page title="Reports" actions={<ExportReport report={report}/>}>
    <ReportTools report={report}/>
    <PaymentReport report={report}/>
  </Page>;
}
