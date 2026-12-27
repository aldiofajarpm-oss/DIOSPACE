// Generated from the Stitch design. Sample data only; not wired to Supabase yet.
import React from 'react'

export default function Memories() {
  return (
    <>
<div className={"flex-1 min-w-0 p-lg md:p-2xl pb-3xl md:pb-2xl"}>
<div className={"max-w-6xl mx-auto flex flex-col gap-xl md:gap-2xl"}>
<section className={"flex flex-col sm:flex-row sm:items-end sm:justify-between gap-lg pb-xl border-b border-border-subtle"}>
<div className={"flex flex-col gap-xs"}>
<h1 className={"font-display text-display-lg-mobile md:text-display-lg text-on-background"} data-design-text-token={"display-lg"}>{" Couple Space "}</h1>
<p className={"font-body text-body-md text-on-surface-muted max-w-prose"} data-design-text-token={"body-md"}>{" Your private archive of shared photos, watch history, saved videos, and favorite moments. "}</p>
</div>
<button type={"button"} data-component-id={"button-with-icon"} data-component-type={"button"} data-component-variant={"with-icon"} className={"inline-flex items-center justify-center gap-sm px-lg py-md rounded-md bg-primary text-on-primary font-label text-label-lg hover:opacity-90 shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"add_photo_alternate"}</span>
<span data-design-text-token={"label-lg"}>{"Add memory"}</span>
</button>
</section>
<div role={"tablist"} aria-label={"Filter memories"} className={"flex flex-wrap items-center gap-sm"}>
<button type={"button"} role={"tab"} aria-selected={"true"} data-filter={"all"} className={"filter-tab px-md py-sm rounded-md bg-primary text-on-primary font-label text-label-md"}>{"All"}</button>
<button type={"button"} role={"tab"} aria-selected={"false"} data-filter={"photos"} className={"filter-tab px-md py-sm rounded-md bg-surface border border-border-subtle text-on-surface-muted hover:text-on-surface font-label text-label-md"}>{"Photos"}</button>
<button type={"button"} role={"tab"} aria-selected={"false"} data-filter={"history"} className={"filter-tab px-md py-sm rounded-md bg-surface border border-border-subtle text-on-surface-muted hover:text-on-surface font-label text-label-md"}>{"Watch history"}</button>
<button type={"button"} role={"tab"} aria-selected={"false"} data-filter={"saved"} className={"filter-tab px-md py-sm rounded-md bg-surface border border-border-subtle text-on-surface-muted hover:text-on-surface font-label text-label-md"}>{"Saved videos"}</button>
<button type={"button"} role={"tab"} aria-selected={"false"} data-filter={"favorites"} className={"filter-tab px-md py-sm rounded-md bg-surface border border-border-subtle text-on-surface-muted hover:text-on-surface font-label text-label-md"}>{"Favorite moments"}</button>
</div>
<section className={"memory-group flex flex-col gap-md"} data-category={"photos favorites"}>
<div className={"flex items-center justify-between"}>
<h2 className={"font-headline text-headline-md text-on-background"} data-design-text-token={"headline-md"}>{"Shared photos & moments"}</h2>
<span className={"font-label text-label-md text-on-surface-muted tabular-nums"} data-design-text-token={"label-md"}>{"24 items"}</span>
</div>
<div className={"grid grid-cols-1 md:grid-cols-2 gap-lg items-stretch"}>
<article className={"bg-surface border border-border-subtle rounded-md overflow-hidden flex flex-col"}>
<div className={"aspect-video w-full bg-surface-elevated overflow-hidden"}>
<img src={"/img-dfb1c0ca.jpg"} alt={"Rainy afternoon coffee in Shimokitazawa"} className={"w-full h-full object-cover"} />
</div>
<div className={"p-lg flex items-start justify-between gap-md"}>
<div className={"flex flex-col gap-xs"}>
<h3 className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Rainy afternoon in Shimokitazawa"}</h3>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Shared by Maya · Dec 27, 2026"}</p>
</div>
<span className={"px-sm py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm shrink-0"} data-design-text-token={"label-sm"}>{"Favorite"}</span>
</div>
</article>
<article className={"bg-surface border border-border-subtle rounded-md overflow-hidden flex flex-col"}>
<div className={"aspect-video w-full bg-surface-elevated overflow-hidden"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrB8Lw522W2jba_HTS2-0wGvPc7t1ANoa2H0ntv1zpICqQZPThFIbO3KoWciZVgq0rJfzCC2zxGtTppVqAqcf4OOi4K4BtyTz9VPFEKhnmX_FehpmpsjDe61F-LmIU-9AETFuTxCcN2OEj286HWK3DYW03mqKgdLXPatYWzNEIFNTrOOjiuHmH7Z57GpwWRQClxEIw14IxK1TpmZ1OvdiBoZ-qoG1tF4JeiDIqlWiMuhSccHJ7XTL5uKEI5wVQ"} alt={"Lisbon rooftop at blue hour"} className={"w-full h-full object-cover"} />
</div>
<div className={"p-lg flex items-start justify-between gap-md"}>
<div className={"flex flex-col gap-xs"}>
<h3 className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Lisbon rooftop blue hour"}</h3>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Shared by Liam · Nov 19, 2026"}</p>
</div>
<span className={"px-sm py-xs rounded-sm bg-surface-elevated text-on-surface-muted font-label text-label-sm shrink-0"} data-design-text-token={"label-sm"}>{"Photo"}</span>
</div>
</article>
</div>
</section>
<section className={"memory-group flex flex-col gap-md"} data-category={"saved"}>
<div className={"flex items-center justify-between"}>
<h2 className={"font-headline text-headline-md text-on-background"} data-design-text-token={"headline-md"}>{"Saved videos for later"}</h2>
<span className={"font-label text-label-md text-on-surface-muted tabular-nums"} data-design-text-token={"label-md"}>{"2 queued"}</span>
</div>
<div className={"grid grid-cols-1 md:grid-cols-2 gap-lg items-stretch"}>
<a href={"/watch"} className={"bg-surface border border-border-subtle rounded-md p-lg flex items-center gap-lg hover:bg-surface-elevated transition-colors duration-state-change ease-state-change"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrDSabDGogEy_s_9KylBxsBxlT-ci7Y3jJM-svh8eBsmFb9j_lxgwEdMGYo57zcVl_lXoc0aW9o1wW0RSg7sqQZMvVOnPLOrA6F_y9oV4t7hamJNlsab1SOHlgnjlcPKy7KJMhv9tG9Sej5pzLcTLai7Qf7HWSI4ZrhBAN0JEFRTN01yTPW7jh69Q97Nyj1cAwpl1ILz5HcAti1IC-lzQpprLb-C2UrhyyWHs6PzgHSP48jp8AzgYviHsA"} alt={"Kyoto Rainy Evening Walk"} className={"w-28 aspect-video rounded-sm object-cover shrink-0"} />
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<h3 className={"font-title text-title-md text-on-surface truncate"} data-design-text-token={"title-md"}>{"Kyoto Rainy Evening Walk (4K)"}</h3>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"YouTube · 18:40 · Saved by Maya"}</p>
</div>
<span className={"material-symbols-outlined text-primary shrink-0"} style={{"fontSize": "22px", "fontVariationSettings": "'FILL' 1"} as React.CSSProperties} aria-hidden={"true"}>{"play_circle"}</span>
</a>
<a href={"/watch"} className={"bg-surface border border-border-subtle rounded-md p-lg flex items-center gap-lg hover:bg-surface-elevated transition-colors duration-state-change ease-state-change"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrAe1OQQm1fx-bitlgQsGgzdNAJJs1VgleGKF43wFS9oHC5jelfzh46t4Q6l7yWADcD-INzC8D4KzK81p756d9f7fCvM-oZe1GqGYkb3pwg8y3BCtkandMHUUENdQZKj_Nx7cZ5pWklIls1OsWC09VMjz5ublTSqHerY_nzeHDlIDsu5ZhjAaqvv4ajJTA_dkTlRTxyvRuFw-jYxKFrzt9BdR2S89yCAMSEVKx9IUFXREh2VsFoQsLO05pg9"} alt={"Late Night Ambient Vinyl Session"} className={"w-28 aspect-video rounded-sm object-cover shrink-0"} />
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<h3 className={"font-title text-title-md text-on-surface truncate"} data-design-text-token={"title-md"}>{"Late Night Ambient Vinyl Session"}</h3>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"YouTube · 54:12 · Saved by Liam"}</p>
</div>
<span className={"material-symbols-outlined text-primary shrink-0"} style={{"fontSize": "22px", "fontVariationSettings": "'FILL' 1"} as React.CSSProperties} aria-hidden={"true"}>{"play_circle"}</span>
</a>
</div>
</section>
<section className={"memory-group flex flex-col gap-md"} data-category={"history favorites"}>
<h2 className={"font-headline text-headline-md text-on-background"} data-design-text-token={"headline-md"}>{"Timeline"}</h2>
<div className={"bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col gap-lg"}>
<div className={"flex items-start gap-lg pb-lg border-b border-border-subtle"}>
<div className={"w-24 shrink-0 font-mono text-mono-sm text-on-surface-muted tabular-nums pt-xs"} data-design-text-token={"mono-sm"}>{"Dec 27"}</div>
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-sm"}>
<span className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Paused Past Lives (2023) at 01:03:42"}</span>
<span className={"px-sm py-xs rounded-sm bg-surface-elevated text-on-surface-muted font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Watch history"}</span>
</div>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Watched together for 1h 03m · Room #04"}</p>
</div>
</div>
<div className={"flex items-start gap-lg pb-lg border-b border-border-subtle"}>
<div className={"w-24 shrink-0 font-mono text-mono-sm text-on-surface-muted tabular-nums pt-xs"} data-design-text-token={"mono-sm"}>{"Dec 22"}</div>
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-sm"}>
<span className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Bookmarked favorite moment: \"That ferry monologue\""}</span>
<span className={"px-sm py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Favorite moment"}</span>
</div>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"Saved from Room chat at 22:14"}</p>
</div>
</div>
<div className={"flex items-start gap-lg"}>
<div className={"w-24 shrink-0 font-mono text-mono-sm text-on-surface-muted tabular-nums pt-xs"} data-design-text-token={"mono-sm"}>{"Dec 18"}</div>
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-sm"}>
<span className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Finished Late Night Ambient Vinyl Session"}</span>
<span className={"px-sm py-xs rounded-sm bg-surface-elevated text-on-surface-muted font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Watch history"}</span>
</div>
<p className={"font-body text-body-sm text-on-surface-muted"} data-design-text-token={"body-sm"}>{"54m 12s · YouTube synced session"}</p>
</div>
</div>
</div>
</section>
</div>
</div>
    </>
  )
}
