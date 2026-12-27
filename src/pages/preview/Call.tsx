// Generated from the Stitch design. Sample data only; not wired to Supabase yet.
import React from 'react'

export default function Call() {
  return (
    <>
<header className={"flex flex-col sm:flex-row sm:items-center justify-between gap-md"}>
<div className={"flex items-center gap-md"}>
<a href={"/"} aria-label={"Back to Home"} className={"inline-flex items-center justify-center w-10 h-10 rounded-md bg-surface border border-border-subtle text-on-surface hover:bg-surface-elevated transition-colors duration-state-change ease-state-change"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "20px"} as React.CSSProperties} aria-hidden={"true"}>{"arrow_back"}</span>
</a>
<div className={"flex flex-col"}>
<h1 className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Maya Chen"}</h1>
<div className={"flex items-center gap-xs"}>
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"14:22"}</span>
</div>
</div>
</div>
<a href={"/watch"} data-component-id={"button-with-icon"} data-component-type={"button"} data-component-variant={"with-icon"} className={"inline-flex items-center gap-sm px-lg py-sm rounded-md bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-colors duration-state-change ease-state-change"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"smart_display"}</span>
<span data-design-text-token={"label-md"}>{"Continue watching together"}</span>
</a>
</header><div className={"flex-1 flex items-center justify-center"}>
<div className={"relative w-full max-w-6xl aspect-video bg-surface border border-border-subtle rounded-md overflow-hidden"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrBxzPq7i7NNAXeLJ-h_m9_J7THOADpFVn0HI0D5auk_YRsNdAGh9f7_MK9g60rM1vOkaiby4b5QS8W9-8Celvg9GdMAfNP6oRNDl6Xmt8xIG76bEfKBjxbjsXpVr_2GGQ3jHOMWRLZu1Bs6axP9TB4sON-f8TZ0Xu5x0BNLf8cp9XX2Mbeb_WY3ABgIqZZ2QvRohCNkX75IbhFOadJyYMn3qClrW4p9AgqHsDaTJeJ-_cDbdveD3Q"} alt={"Maya Chen on video call"} className={"w-full h-full object-cover"} />
<div className={"absolute bottom-md left-md px-md py-xs rounded-sm bg-background border border-border-subtle flex items-center gap-xs"}>
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>
<span className={"font-label text-label-md text-on-surface"} data-design-text-token={"label-md"}>{"Maya Chen"}</span>
</div>
<div className={"absolute bottom-md right-md w-28 sm:w-44 aspect-video rounded-md bg-surface-elevated border border-border-subtle overflow-hidden"}>
<img id={"self-cam-img"} src={"https://lh3.googleusercontent.com/aida/ALJJyrD9WI32wFRR7vQDirh7Bp7CF7sXsjX36HW8mqhzJmfM9yG_H4ktgBj6zIq-iMEGCkKiaO1R3McFZ10U20OQLJZ9p8mnv-2dIIj1S0FE2OWnL0cD4hgftf0sIiUVl9nKpvcYfACHNSKEaXLQQhfguSqgWGrXOtqNkAoo6pqKVz4fT2Q9K0bkFb_PgoIJ6TbiJQEzKJd1LCi0sQOnTX9QIWWhyoCM6jV17DpNhUjxE_yCnavlew"} alt={"Your camera preview"} className={"w-full h-full object-cover"} />
<div id={"self-cam-off"} className={"hidden w-full h-full bg-surface-elevated flex items-center justify-center"}>
<span className={"material-symbols-outlined text-on-surface-muted"} style={{"fontSize": "24px"} as React.CSSProperties} aria-hidden={"true"}>{"videocam_off"}</span>
</div>
<span className={"absolute bottom-xs left-xs px-xs py-xs rounded-sm bg-background font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"You"}</span>
</div>
</div>
</div>
    </>
  )
}
