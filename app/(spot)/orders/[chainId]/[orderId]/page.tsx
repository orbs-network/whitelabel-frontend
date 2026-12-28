import { useParams, useSearchParams } from "react-router-dom";
import { isAddress } from "viem";
import { SPOT_CHAINS } from "@/lib/consts";
import { OrderDetailPage } from "@/features/order-history/order-page";
import NotFound from "@/app/not-found";

export default function OrderPage() {
  const { chainId, orderId } = useParams();
  const [params] = useSearchParams();
  const accounts = params.getAll("account");
  const account = accounts[0];
  if (!SPOT_CHAINS.some(network => String(network.id) === chainId) || !orderId || orderId.length > 512 ||
      accounts.length > 1 || (account !== undefined && !isAddress(account))) return <NotFound />;

  return <OrderDetailPage chainId={Number(chainId)} orderId={orderId} account={account} />;
}
