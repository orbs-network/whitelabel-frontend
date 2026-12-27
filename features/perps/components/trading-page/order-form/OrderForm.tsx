import { useMarkets } from "@/features/perps/hooks/useMarkets";
import { TradingServiceError } from "@/features/perps/components/TradingServiceError";
import { Separator } from "@/components/ui/separator";
import { useIsMobile } from "@/features/perps/hooks/useIsMobile";
import { PriceInputs } from "./PriceInputs";
import { DesktopLeverageModal } from "./LeverageModals";
import { BalanceAndCurrentPosition } from "./BalanceAndCurrentPosition";
import { OrderConfirmModal } from "./OrderConfirmModal";
import { OrderInfo } from "./OrderInfo";
import { OrderOptions } from "./OrderOptions";
import { OrderSizeInput } from "./OrderSizeInput";
import { OrderTypeTabs } from "./OrderTypeTabs";
import { SideToggle } from "./SideToggle";
import OrderFormProvider from "@/features/perps/context/order-form/Provider";


export function OrderForm() {
  const isMobile = useIsMobile();
  const { isUnavailable } = useMarkets();
  if (isUnavailable) return <TradingServiceError />;
  return (
    <OrderFormProvider>
      <div className="overflow-hidden flex flex-col h-full">
        <OrderTypeTabs />
        <SideToggle />
        <DesktopLeverageModal />
        <BalanceAndCurrentPosition />
        <PriceInputs />
        <OrderSizeInput />
        <OrderOptions />
        <div className="mt-auto">
        {!isMobile && <OrderConfirmModal />}
        <Separator className="my-2.5" />
        <OrderInfo />
        {isMobile && <OrderConfirmModal />}
        </div>
      </div>
    </OrderFormProvider>
  );
}
