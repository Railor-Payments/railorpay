import { useQuery } from "@tanstack/react-query";
import type { Merchant } from "@shared/schema";
import { MoRDemo } from "@/components/MoRDemo";
import { Page } from "@/components/desk/Page";
import { PremiumOffer, usePremiumVisit } from "@/components/desk/Premium";
import { Pane, RowsWait } from "@/components/desk/parts";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";

function PremiumUPIAccess({ merchant }: { merchant?: Merchant }) {
  usePremiumVisit(true, "upi_access", "beta_features");
  return <MoRDemo merchant={merchant}/>;
}

export default function DashboardBetaFeatures() {
  const { data: merchant, isLoading } = useQuery<Merchant>({ queryKey: ["/api/merchants"] });
  const { isPremium } = useMerchantPremium();

  return <Page title="Labs" subtitle="Try ideas before they are built. Nothing on this page moves money.">
    {!isPremium ? <PremiumOffer title="Try what comes next.">Labs is open to Premium accounts. Every demo in it is simulated.</PremiumOffer>
      : isLoading ? <Pane flush><RowsWait/></Pane>
      : <PremiumUPIAccess merchant={merchant}/>}
  </Page>;
}
