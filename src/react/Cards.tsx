import { useEffect, useState, type ReactElement } from 'react';
import { parseTime } from '../core/time';
import type { CardConfig, PlayerEventType, Viewer } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import { safeHref } from '../core/links';
import { buttonStyle } from './Overlays';
import { REGISTER_INTERRUPT } from './Webinar';

interface CardProps {
  settings: CardConfig & { image?: string };
  /** Event when the card appears. */
  shown: PlayerEventType;
  onOpen: (href: string) => void;
  decline?: { text: string; onClick: () => void };
}

function Card({ settings, shown, onOpen, decline }: CardProps) {
  const { controller } = usePlayer();
  const href = safeHref(settings.link);
  useEffect(() => controller.emit(shown), [controller, shown]);
  return (
    <aside className="pp-offer" aria-label={settings.headline}
      style={{ ...(settings.background && { background: settings.background }), ...(settings.color && { color: settings.color }) }}>
      {settings.image && <img src={settings.image} alt="" />}
      <div>
        <p className="pp-offer-title">{settings.headline}</p>
        {settings.text && <p className="pp-offer-text">{settings.text}</p>}
      </div>
      {href && (
        <a className="pp-cta" href={href} {...(settings.openInNewTab && { target: '_blank', rel: 'noopener' })}
          style={buttonStyle(settings.buttonColor, settings.buttonTextColor, settings.buttonRadius)}
          onClick={() => onOpen(href)}>{settings.buttonText}</a>
      )}
      {decline && <button type="button" className="pp-link" onClick={decline.onClick}>{decline.text}</button>}
    </aside>
  );
}

/** Close enough to the end to count as watched. */
const END_MARGIN = 2;

/**
 * Giveaway, offer and upsell that belong with the video right now. Going back in the video does not hide them again.
 * `floating` is for fullscreen, where they cover part of the picture. A giveaway that is there from the start then waits below the video.
 */
export function useCards(viewer: Viewer | undefined, floating: boolean): ReactElement | null {
  const { controller, config, tookOffer, onTakeOffer } = usePlayer();
  const { stickyOffer, giveaway, upsell, webinar } = config;
  const [declined, setDeclined] = useState(false);
  const useReached = (at: number | string) => usePlayerState((state) => state.started && state.reached >= (parseTime(at) ?? 0));
  const offerReached = useReached(stickyOffer.at);
  const giveawayReached = useReached(giveaway.at);
  const upsellReached = useReached(upsell.at);
  const finished = usePlayerState((state) => state.started && state.duration > 0 && state.reached >= state.duration - END_MARGIN);
  const registering = usePlayerState((state) => state.interrupt === REGISTER_INTERRUPT);

  const registered = webinar.enabled ? Boolean(viewer?.email) && !registering : true;
  const hasGiveaway = giveaway.enabled && { registration: registered && !floating, moment: giveawayReached, end: finished }[giveaway.when];
  const hasUpsell = upsell.enabled && !declined && (upsell.when === 'click' ? tookOffer : upsellReached);
  const hasOffer = stickyOffer.enabled && offerReached && !hasUpsell;
  if (!hasGiveaway && !hasUpsell && !hasOffer) return null;
  return (
    <>
      {hasGiveaway && <Card settings={giveaway} shown="giveaway-show" onOpen={(href) => controller.emit('giveaway-click', href)} />}
      {hasOffer && <Card settings={stickyOffer} shown="offer-show" onOpen={(href) => { controller.emit('offer-click', href); onTakeOffer(); }} />}
      {hasUpsell && (
        <Card settings={upsell} shown="upsell-show" onOpen={(href) => controller.emit('upsell-click', href)}
          {...(upsell.declineText && { decline: { text: upsell.declineText, onClick: () => { controller.emit('upsell-decline'); setDeclined(true); } } })} />
      )}
    </>
  );
}
