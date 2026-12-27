import { useMarkets } from "../../../hooks/useMarkets";
import { TradingServiceError } from "../../TradingServiceError";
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
import { CompareVenuePrices } from "./venue-comparison/CompareVenuePrices";

import { SelectedVenueRow } from "./SelectedVenueRow";
import { SymbolAdjustmentBanner } from "@/features/perps/components/SymbolAdjustment";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { useMarketAdjustment } from "@/features/perps/hooks/useSymbolAdjustment";


export function OrderForm() {
  const isMobile = useIsMobile();
  const { symbol } = useTradeSymbol();
  const adjustment = useMarketAdjustment(symbol);
  const { isUnavailable } = useMarkets();
  if (isUnavailable) return <TradingServiceError />;
  return (
    <OrderFormProvider>
      <div className={`overflow-hidden flex flex-col ${isMobile ? "h-full" : "h-[650px] shrink-0"}`}>
        <OrderTypeTabs />
        <SymbolAdjustmentBanner adjustment={adjustment} />
        <SideToggle />
        <DesktopLeverageModal />
        <div className="mt-2 flex flex-col gap-[5px] min-[1000px]:mt-0">
          <SelectedVenueRow />
          <BalanceAndCurrentPosition />
        </div>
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
      <CompareVenuePrices />
    </OrderFormProvider>
  );
}
