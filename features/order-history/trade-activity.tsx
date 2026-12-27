"use client";

import { useTranslations } from "@/lib/use-translations";
import { OrderRate } from "./order-rate";

import { useState } from "react";
import { OrderStatus } from "@orbs-network/spot-ui";
import { ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon, Clock3Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyableIdentifier } from "./order-overview";
import { getExplorerUrl, makeEllipsisAddress } from "@/lib/utils";
import { formatOrderAmount, formatDetailDate, type DerivedHistoryOrder } from "./format";
import styles from "./order-page.module.css";

export function TradeActivity({ details }: { details: DerivedHistoryOrder }) {
  const t = useTranslations();
  const [requestedPage, setPage] = useState(0);
  const perPage = 5;
  const pageCount = Math.max(1, Math.ceil(details.fills.length / perPage));
  const page = Math.min(requestedPage, pageCount - 1);
  // Fills are chronological; preserve that order across pages too.
  const start = page * perPage;
  const fills = details.fills.slice(start, start + perPage);
  return <section className={styles.section} aria-label="Filled trades">
    {fills.length ? <ol className={styles.fills} aria-label="Completed trades">
      {fills.map((fill, index) => {
        const number = start + index + 1;
        const hash = fill.txHash || (details.fills.length === 1 && details.totalTrades <= 1 ? details.original.txHash : undefined);
        const explorerUrl = getExplorerUrl(details.original.chainId, hash);
        return <li key={`${fill.txHash}-${fill.timestamp}-${number}`} className={styles.fill}>
          <div className={styles.fillContent}>
            <div className={styles.fillHeading}>
              <h3>{t("Trade {number}", { number })}</h3>
              <p className={styles.caption}>{formatDetailDate(fill.timestamp)}</p>
            </div>
            <dl data-fill-amounts className={styles.fillAmounts}>
              <div><dt>{t("Sold")}</dt><dd title={fill.inputAmount.ui}>{formatOrderAmount(fill.inputAmount.ui, details.inputToken)} <span>{details.inputToken?.symbol}</span></dd></div>
              <div><dt>{t("Received")}</dt><dd title={fill.outputAmount.ui}>{formatOrderAmount(fill.outputAmount.ui, details.outputToken)} <span>{details.outputToken?.symbol}</span></dd></div>
            </dl>
            <dl data-fill-rate className={styles.fillRate}>
              <dt>{t("Execution rate")}</dt>
              <dd><OrderRate value={fill.executionRate} inputSymbol={details.inputToken?.symbol} outputSymbol={details.outputToken?.symbol} /></dd>
              <dt>{t("Transaction")}</dt>
              <dd>{!hash ? t("Transaction hash unavailable.") : explorerUrl
                ? <a href={explorerUrl} target="_blank" rel="noopener noreferrer" className={styles.transactionLink} title={hash}>
                    {makeEllipsisAddress(hash)}<ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
                  </a>
                : <CopyableIdentifier value={hash} label="transaction hash" />}</dd>
            </dl>
          </div>
        </li>;
      })}
    </ol> : <div className={styles.emptyActivity}>
      <Clock3Icon aria-hidden="true" className="size-6 text-muted-foreground" />
      <p>{t("No trades filled yet")}</p>
      <span className={styles.caption}>{details.original.status === OrderStatus.Open ? t("Completed trades and transaction links will appear here.") : t("This order closed without any trades being filled.")}</span>
    </div>}
    {pageCount > 1 && <nav aria-label="Trade activity pages" className={styles.pagination}>
      <span role="status" className={styles.caption}>{page * perPage + 1}–{Math.min((page + 1) * perPage, details.fills.length)} of {details.fills.length} trades</span>
      <div className="flex gap-2">
        <Button variant="outline" size="icon" className="size-11" aria-label="Older trades" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeftIcon aria-hidden="true" /></Button>
        <Button variant="outline" size="icon" className="size-11" aria-label="Newer trades" disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}><ChevronRightIcon aria-hidden="true" /></Button>
      </div>
    </nav>}
  </section>;
}
