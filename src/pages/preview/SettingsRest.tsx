// Generated from the Stitch design. Sample data only; not wired to Supabase yet.
import React from 'react'

export default function SettingsRest() {
  return (
    <>
<div className={"flex flex-col gap-xl"}>
<div className={"grid grid-cols-1 md:grid-cols-2 gap-xl items-stretch"}>
<section className={"bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col gap-lg"}>
<h2 className={"font-headline text-headline-md text-on-surface"} data-design-text-token={"headline-md"}>{"Notifications"}</h2>
<div className={"flex flex-col gap-md"}>
<label className={"flex items-center justify-between gap-md cursor-pointer"}>
<div className={"flex flex-col"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Watch room invites"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Alert when Maya starts a room"}</span>
</div>
<input type={"checkbox"} defaultChecked className={"w-5 h-5 rounded-sm bg-surface-elevated border-border-subtle text-primary focus:ring-primary"} />
</label>
<label className={"flex items-center justify-between gap-md cursor-pointer pt-md border-t border-border-subtle"}>
<div className={"flex flex-col"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Date night reminders"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"15 minutes before scheduled time"}</span>
</div>
<input type={"checkbox"} defaultChecked className={"w-5 h-5 rounded-sm bg-surface-elevated border-border-subtle text-primary focus:ring-primary"} />
</label>
<label className={"flex items-center justify-between gap-md cursor-pointer pt-md border-t border-border-subtle"}>
<div className={"flex flex-col"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Message sounds"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Quiet chime outside watch rooms"}</span>
</div>
<input type={"checkbox"} className={"w-5 h-5 rounded-sm bg-surface-elevated border-border-subtle text-primary focus:ring-primary"} />
</label>
</div>
</section>
<section className={"bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col gap-lg"}>
<h2 className={"font-headline text-headline-md text-on-surface"} data-design-text-token={"headline-md"}>{"Privacy"}</h2>
<div className={"flex flex-col gap-md"}>
<label className={"flex items-center justify-between gap-md cursor-pointer"}>
<div className={"flex flex-col"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Two-account room lock"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Block external links and guests"}</span>
</div>
<input type={"checkbox"} defaultChecked className={"w-5 h-5 rounded-sm bg-surface-elevated border-border-subtle text-primary focus:ring-primary"} />
</label>
<label className={"flex items-center justify-between gap-md cursor-pointer pt-md border-t border-border-subtle"}>
<div className={"flex flex-col"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Read receipts"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Show when messages are read"}</span>
</div>
<input type={"checkbox"} defaultChecked className={"w-5 h-5 rounded-sm bg-surface-elevated border-border-subtle text-primary focus:ring-primary"} />
</label>
<label className={"flex items-center justify-between gap-md cursor-pointer pt-md border-t border-border-subtle"}>
<div className={"flex flex-col"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Share online status"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Let Maya see when you open the app"}</span>
</div>
<input type={"checkbox"} defaultChecked className={"w-5 h-5 rounded-sm bg-surface-elevated border-border-subtle text-primary focus:ring-primary"} />
</label>
</div>
</section>
</div>
<div className={"grid grid-cols-1 md:grid-cols-2 gap-xl items-stretch"}>
<section className={"bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col justify-between gap-lg"}>
<div className={"flex flex-col gap-md"}>
<div className={"flex items-center justify-between"}>
<h2 className={"font-headline text-headline-md text-on-surface"} data-design-text-token={"headline-md"}>{"Media storage"}</h2>
<span className={"font-mono text-mono-sm text-on-surface tabular-nums"} data-design-text-token={"mono-sm"}>{"14.2 / 50 GB"}</span>
</div>
<div className={"w-full h-2 bg-surface-elevated rounded-full overflow-hidden"}>
<div className={"h-2 bg-primary w-1/3 rounded-full"}></div>
</div>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{" Private video uploads (11.8 GB) and shared photos (2.4 GB). "}</p>
</div>
<div >
<button type={"button"} className={"px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface font-label text-label-md hover:bg-border-subtle"}>
<span data-design-text-token={"label-md"}>{"Manage uploads"}</span>
</button>
</div>
</section>
<section className={"bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col gap-lg"}>
<h2 className={"font-headline text-headline-md text-on-surface"} data-design-text-token={"headline-md"}>{"Theme preferences"}</h2>
<div className={"grid grid-cols-2 gap-sm"}>
<button type={"button"} className={"p-md rounded-md bg-surface-elevated border-2 border-primary text-left flex flex-col gap-xs"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"Dark (Default)"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Low-glare cinema"}</span>
</button>
<button type={"button"} className={"p-md rounded-md bg-surface-elevated border border-border-subtle text-left flex flex-col gap-xs hover:border-on-surface-muted"}>
<span className={"font-label text-label-lg text-on-surface"} data-design-text-token={"label-lg"}>{"True Black"}</span>
<span className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"OLED theater mode"}</span>
</button>
</div>
</section>
</div>
<section className={"bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col sm:flex-row sm:items-center justify-between gap-md"}>
<div className={"flex flex-col gap-xs"}>
<h2 className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Disconnect partner account"}</h2>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Ends active watch rooms and archives shared history."}</p>
</div>
<button type={"button"} data-component-id={"button-destructive"} data-component-type={"button"} data-component-variant={"destructive"} className={"px-lg py-sm rounded-md bg-error text-on-error font-label text-label-md hover:opacity-90 shrink-0"}>
<span data-design-text-token={"label-md"}>{"Unpair account"}</span>
</button>
</section>
</div>
    </>
  )
}
