import type { JSX, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useSnapshot } from "valtio";
import { decodeBlurHash } from "fast-blurhash";
import type { MediaAttachment } from "../../api/types";
import { t } from "../../i18n/pt-BR";
import { setMediaViewer, store } from "../../state/store";
import { Icon } from "../ui/Icon";
import "./status.css";

function attachmentRatio(att: MediaAttachment): number | undefined {
  const original = att.meta?.original;
  if (!original) return undefined;
  return (
    original.aspect ||
    (original.width && original.height ? original.width / original.height : undefined)
  );
}

/** An animated GIF kept as an `image` attachment (instance did not convert it). */
function isGifUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url, location.origin).pathname.toLowerCase().endsWith(".gif");
  } catch {
    return false;
  }
}

function BlurhashCanvas({ hash }: { hash: string }): JSX.Element | null {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || hash.length < 6) return;
    try {
      const w = 16;
      const h = 16;
      const pixels = decodeBlurHash(hash, w, h);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const imageData = ctx.createImageData(w, h);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
    } catch {
      /* hash inválido */
    }
  }, [hash]);
  if (hash.length < 6) return null;
  return <canvas ref={ref} class="blurhash" aria-hidden />;
}

function MediaBody({
  attachment,
  full,
  description,
  style,
  animated,
  videoRef,
  loaded,
  setLoaded,
}: {
  attachment: MediaAttachment;
  full: string | undefined;
  description: string;
  style: { aspectRatio: string; width: string | undefined } | undefined;
  animated: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  loaded: boolean;
  setLoaded: (value: boolean) => void;
}): JSX.Element | null {
  const animatedVideo = animated && attachment.type === "gifv";
  if (animatedVideo) {
    return (
      <video
        ref={videoRef}
        src={full}
        poster={attachment.previewUrl}
        autoPlay
        loop
        muted
        playsInline
        aria-label={description}
      />
    );
  }
  switch (attachment.type) {
    case "image":
    case "gifv":
      return (
        <img
          src={animated ? full : attachment.previewUrl}
          alt={description}
          width={attachment.meta?.original?.width ?? undefined}
          height={attachment.meta?.original?.height ?? undefined}
          loading="lazy"
          decoding="async"
          style={style}
          class={loaded ? "loaded" : ""}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
      );
    case "video":
      return (
        <video
          src={full}
          poster={attachment.previewUrl}
          controls
          preload="metadata"
          playsInline
          muted
          aria-label={description}
        />
      );
    case "audio":
      return <audio src={full} controls preload="metadata" />;
    case "unknown":
      if (!full) return null;
      return (
        <a
          class="media-unknown"
          href={full}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
        >
          <Icon name="link-line" size={18} />
          <span>{description}</span>
        </a>
      );
    default:
      return null;
  }
}

function MediaVisual({
  attachment,
  full,
  description,
  style,
  animated,
}: {
  attachment: MediaAttachment;
  full: string | undefined;
  description: string;
  style: { aspectRatio: string; width: string | undefined } | undefined;
  animated: boolean;
}): JSX.Element {
  const [loaded, setLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const animatedVideo = animated && attachment.type === "gifv";
  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) void video.play().catch(() => {});
        else video.pause();
      }
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [animatedVideo]);

  return (
    <>
      {attachment.blurhash && <BlurhashCanvas hash={attachment.blurhash} />}
      <MediaBody
        attachment={attachment}
        full={full}
        description={description}
        style={style}
        animated={animated}
        videoRef={videoRef}
        loaded={loaded}
        setLoaded={setLoaded}
      />
      {attachment.type === "gifv" && <span class="gif-badge">GIF</span>}
    </>
  );
}

function MediaItem({
  attachment,
  total,
  sensitive,
  onOpen,
}: {
  attachment: MediaAttachment;
  total: number;
  sensitive: boolean;
  onOpen: (e: MouseEvent) => void;
}): JSX.Element {
  const [revealed, setRevealed] = useState(false);
  const autoplayGifs = useSnapshot(store).settings.autoplayGifs;
  const ratio = attachmentRatio(attachment);
  const single = total === 1;
  const blurred = sensitive && !revealed;
  const style = ratio
    ? {
        aspectRatio: String(ratio),
        width: single ? `min(100%, ${Math.round(480 * ratio)}px)` : undefined,
      }
    : undefined;
  const description = attachment.description || t.media;
  const full = attachment.url ?? attachment.previewUrl;
  const isGif = attachment.type === "gifv" || isGifUrl(attachment.url);
  const animated = autoplayGifs && isGif && !blurred;

  return (
    <figure
      class={`media-item type-${attachment.type} ${single ? "single" : ""}`}
      style={style}
      onClick={onOpen}
    >
      {!blurred && (
        <MediaVisual
          attachment={attachment}
          full={full}
          description={description}
          style={style}
          animated={animated}
        />
      )}
      {blurred && (
        <div class="media-blur">
          <button
            class="btn sm ghost"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRevealed(true);
            }}
          >
            <Icon name="eye-line" size={15} />
            {t.showMedia}
          </button>
        </div>
      )}
    </figure>
  );
}

export function MediaGrid({
  attachments,
  instance,
  sensitive,
}: {
  attachments: readonly MediaAttachment[];
  instance?: string;
  sensitive?: boolean;
}): JSX.Element | null {
  if (!attachments.length) return null;
  const open =
    (index: number) =>
    (e: MouseEvent): void => {
      e.stopPropagation();
      setMediaViewer({
        instance: instance ?? store.instance?.uri ?? "",
        attachments: [...attachments],
        index,
      });
    };
  return (
    <div class={`media-grid count-${Math.min(attachments.length, 4)}`}>
      {attachments.map((attachment, index) => (
        <MediaItem
          key={attachment.id}
          attachment={attachment}
          total={attachments.length}
          sensitive={!!sensitive}
          onOpen={open(index)}
        />
      ))}
    </div>
  );
}
