// Generated from the Stitch design. Sample data only; not wired to Supabase yet.
import React from 'react'

export default function Watch() {
  return (
    <>
<div className={"flex-1 min-w-0 flex flex-col xl:flex-row pb-3xl md:pb-0"}>
<div className={"flex-1 min-w-0 p-lg md:p-xl flex flex-col gap-lg"}>
<div className={"bg-surface border border-border-subtle rounded-md p-md flex flex-wrap items-center justify-between gap-md"}>
<div className={"flex flex-wrap items-center gap-sm"}>
<span className={"inline-flex items-center gap-xs px-md py-xs rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums"} data-design-text-token={"label-md"}>
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>{" Synced · 14ms "}</span>
<span className={"px-sm py-xs rounded-sm bg-surface-elevated border border-border-subtle font-mono text-mono-sm text-on-surface tabular-nums"} data-design-text-token={"mono-sm"}>{" #DS-4092 "}</span>
<div className={"flex items-center gap-sm pl-xs"}>
<div className={"flex items-center gap-xs px-sm py-xs rounded-full bg-surface-elevated border border-border-subtle"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrD2aqqiHOWcYpoctOSWreTGOCQzUNulD55ATUAhOqLsSIJt2MDaEPhZbyLpAJw4PRBL8OApKLdFVaJrz2SxAQvzg8MifOIqE7lRmpYdnh4CPO4Wmx70ufnRjF3TIMd-jYcT_3YwfgrX7_HJdv6zlEJYJxMHGRGaESOHKzsGAUm0emwnuWf4N01Mn2EYEd2nsP609vx7uB2Cm2J-LbX0ZmPdKZiDorN5zxFTWhXGKhNrJYwOdg"} alt={"Maya Chen"} className={"w-5 h-5 rounded-full object-cover"} />
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>
<span id={"partner-activity"} className={"font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"Maya · Watching"}</span>
</div>
<div className={"hidden sm:flex items-center gap-xs px-sm py-xs rounded-full bg-surface-elevated border border-border-subtle"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrD9WI32wFRR7vQDirh7Bp7CF7sXsjX36HW8mqhzJmfM9yG_H4ktgBj6zIq-iMEGCkKiaO1R3McFZ10U20OQLJZ9p8mnv-2dIIj1S0FE2OWnL0cD4hgftf0sIiUVl9nKpvcYfACHNSKEaXLQQhfguSqgWGrXOtqNkAoo6pqKVz4fT2Q9K0bkFb_PgoIJ6TbiJQEzKJd1LCi0sQOnTX9QIWWhyoCM6jV17DpNhUjxE_yCnavlew"} alt={"Liam K."} className={"w-5 h-5 rounded-full object-cover"} />
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>
<span className={"font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"Liam · Online"}</span>
</div>
</div>
</div>
<div className={"flex items-center gap-sm"}>
<button id={"invite-btn"} type={"button"} data-component-id={"button-secondary"} data-component-type={"button"} data-component-variant={"secondary"} className={"inline-flex items-center gap-xs px-md py-xs rounded-md bg-surface-elevated text-on-surface border border-border-subtle font-label text-label-md hover:bg-border-subtle transition-colors duration-state-change ease-state-change"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "16px"} as React.CSSProperties} aria-hidden={"true"}>{"link"}</span>
<span id={"invite-label"} data-design-text-token={"label-md"}>{"Copy invite link"}</span>
</button>
<a href={"/"} className={"inline-flex items-center gap-xs px-md py-xs rounded-md bg-surface-elevated text-on-surface-muted border border-border-subtle font-label text-label-md hover:text-on-surface hover:bg-border-subtle transition-colors duration-state-change ease-state-change"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "16px"} as React.CSSProperties} aria-hidden={"true"}>{"logout"}</span>
<span data-design-text-token={"label-md"}>{"Leave room"}</span>
</a>
</div>
</div>
<section aria-label={"Video player"} className={"bg-surface border border-border-subtle rounded-md overflow-hidden flex flex-col"}>
<div className={"relative aspect-video w-full bg-scrim overflow-hidden"}>
<img id={"player-poster"} src={"https://lh3.googleusercontent.com/aida/ALJJyrBBgrWXcjNur2mTIsiNYcNqMimqtOvUUqmto9MS6wCinu8sds0iByeDh-YYHzeNF-9akvaQ6lXX1tcELT8YoT9Y3jdD-k2MYWIm6nFYLWYimEU4n3XEH88MHyhYwu4Gnn-WAICWsaJDYVUoG6icDIf-YIOWJVA4cfaX1TUijgLxX7sQfgcKpdO7pYNF3BIfBRi91JdxkAI20mG2t8Oq2gh24j--uF6wBFZwpZrrcBpp61Irs1BWaN3tDg"} alt={"Past Lives video frame"} className={"w-full h-full object-cover"} />
<div className={"absolute top-md left-md flex items-center gap-xs px-sm py-xs rounded-sm bg-background border border-border-subtle"}>
<span className={"material-symbols-outlined text-primary"} style={{"fontSize": "14px"} as React.CSSProperties} aria-hidden={"true"}>{"lock"}</span>
<span id={"player-source-badge"} className={"font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"Private Upload · 1080p"}</span>
</div>
<div id={"buffering-badge"} className={"hidden absolute top-md right-md flex items-center gap-xs px-sm py-xs rounded-sm bg-warning-container text-on-warning-container border border-border-subtle"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "14px"} as React.CSSProperties} aria-hidden={"true"}>{"progress_activity"}</span>
<span className={"font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Buffering for Maya..."}</span>
</div>
<div id={"reaction-toast"} className={"hidden absolute bottom-md right-md px-md py-xs rounded-full bg-surface-elevated border border-border-subtle flex items-center gap-xs"}>
<span className={"font-label text-label-md text-on-surface"} data-design-text-token={"label-md"}>{"Maya reacted:"}</span>
<span id={"reaction-emoji"} className={"font-label text-label-md text-on-primary-container"} data-design-text-token={"label-md"}></span>
</div>
</div>
<div className={"p-md md:p-lg bg-surface flex flex-col gap-md border-t border-border-subtle"}>
<div className={"flex items-center gap-md"}>
<span id={"current-time"} className={"font-mono text-mono-sm text-on-surface tabular-nums"} data-design-text-token={"mono-sm"}>{"01:03:42"}</span>
<input id={"seek-slider"} type={"range"} min={"0"} max={"100"} defaultValue={"60"} aria-label={"Seek video timeline"} className={"flex-1 min-w-0 h-1.5 bg-surface-elevated rounded-full accent-primary cursor-pointer"} />
<span id={"total-duration"} className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"01:46:00"}</span>
</div>
<div className={"flex flex-wrap items-center justify-between gap-sm md:gap-md"}>
<div className={"flex items-center gap-xs sm:gap-sm"}>
<button id={"play-pause-btn"} type={"button"} aria-label={"Play or pause for both"} className={"inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-md bg-primary text-on-primary hover:opacity-90 transition-colors duration-state-change ease-state-change"}>
<span id={"play-pause-icon"} className={"material-symbols-outlined"} style={{"fontSize": "20px", "fontVariationSettings": "'FILL' 1"} as React.CSSProperties} aria-hidden={"true"}>{"pause"}</span>
</button>
<button type={"button"} aria-label={"Rewind 10 seconds"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated text-on-surface border border-border-subtle hover:bg-border-subtle"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"replay_10"}</span>
</button>
<button type={"button"} aria-label={"Forward 10 seconds"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated text-on-surface border border-border-subtle hover:bg-border-subtle"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"forward_10"}</span>
</button>
<div className={"hidden sm:flex items-center gap-xs pl-sm"}>
<button type={"button"} aria-label={"Mute volume"} className={"inline-flex items-center justify-center w-8 h-8 rounded-sm text-on-surface-muted hover:text-on-surface"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"volume_up"}</span>
</button>
<input type={"range"} min={"0"} max={"100"} defaultValue={"80"} aria-label={"Volume"} className={"w-20 h-1 bg-surface-elevated rounded-full accent-primary cursor-pointer"} />
</div>
<button id={"buffer-toggle-btn"} type={"button"} className={"hidden md:inline-flex items-center gap-xs px-sm py-xs rounded-sm bg-surface-elevated border border-border-subtle text-on-surface-muted hover:text-on-surface font-label text-label-sm ml-xs"}>
<span className={"w-2 h-2 rounded-full bg-success inline-block"} id={"sync-dot"} aria-hidden={"true"}></span>
<span id={"sync-state-label"} data-design-text-token={"label-sm"}>{"Synced"}</span>
</button>
</div>
<div className={"flex items-center gap-xs"}>
<button type={"button"} data-react={"👍"} className={"react-btn px-sm py-xs rounded-sm bg-surface-elevated border border-border-subtle text-on-surface font-label text-label-md hover:bg-border-subtle"} aria-label={"Send thumbs up reaction"}>{"👍"}</button>
<button type={"button"} data-react={"😂"} className={"react-btn px-sm py-xs rounded-sm bg-surface-elevated border border-border-subtle text-on-surface font-label text-label-md hover:bg-border-subtle"} aria-label={"Send laugh reaction"}>{"😂"}</button>
<button type={"button"} data-react={"😮"} className={"react-btn px-sm py-xs rounded-sm bg-surface-elevated border border-border-subtle text-on-surface font-label text-label-md hover:bg-border-subtle"} aria-label={"Send surprised reaction"}>{"😮"}</button>
<button type={"button"} aria-label={"Toggle fullscreen"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated text-on-surface border border-border-subtle hover:bg-border-subtle ml-xs"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"fullscreen"}</span>
</button>
</div>
</div>
</div>
</section>
<div role={"tablist"} aria-label={"Room panels"} className={"grid grid-cols-2 gap-sm xl:hidden"}>
<button id={"tab-queue-btn"} type={"button"} role={"tab"} aria-selected={"true"} className={"py-sm px-md rounded-md bg-primary text-on-primary font-label text-label-md text-center"}>{" Queue (3) "}</button>
<button id={"tab-chat-btn"} type={"button"} role={"tab"} aria-selected={"false"} className={"py-sm px-md rounded-md bg-surface border border-border-subtle text-on-surface-muted font-label text-label-md text-center"}>{" Room chat "}</button>
</div>
<section id={"queue-panel"} className={"flex flex-col gap-md"}>
<div className={"flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md"}>
<div className={"flex items-center gap-sm"}>
<h2 className={"font-headline text-headline-md text-on-background"} data-design-text-token={"headline-md"}>{"Room queue"}</h2>
<span className={"font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"Drag to reorder"}</span>
</div>
<form id={"add-queue-form"} className={"flex items-center gap-sm flex-1 sm:max-w-[28rem]"}>
<input id={"add-queue-input"} type={"url"} placeholder={"Paste YouTube URL or upload link"} aria-label={"Add video URL"} className={"flex-1 min-w-0 px-md py-sm rounded-md bg-surface border border-border-subtle text-on-surface placeholder-on-surface-muted font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-primary"} />
<button type={"submit"} className={"px-md py-sm rounded-md bg-primary text-on-primary font-label text-label-md shrink-0 hover:opacity-90"}>
<span data-design-text-token={"label-md"}>{"Add video"}</span>
</button>
</form>
</div>
<div id={"queue-list"} className={"flex flex-col gap-sm"}>
<div className={"bg-surface border border-primary rounded-md p-md flex items-center gap-md"}>
<span className={"material-symbols-outlined text-on-surface-muted shrink-0"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"play_arrow"}</span>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrBBgrWXcjNur2mTIsiNYcNqMimqtOvUUqmto9MS6wCinu8sds0iByeDh-YYHzeNF-9akvaQ6lXX1tcELT8YoT9Y3jdD-k2MYWIm6nFYLWYimEU4n3XEH88MHyhYwu4Gnn-WAICWsaJDYVUoG6icDIf-YIOWJVA4cfaX1TUijgLxX7sQfgcKpdO7pYNF3BIfBRi91JdxkAI20mG2t8Oq2gh24j--uF6wBFZwpZrrcBpp61Irs1BWaN3tDg"} alt={"Past Lives thumbnail"} className={"w-24 aspect-video rounded-sm object-cover shrink-0"} />
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-xs"}>
<span className={"px-sm py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Current video"}</span>
<span className={"font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"Private Upload"}</span>
</div>
<p className={"font-title text-title-md text-on-surface truncate"} data-design-text-token={"title-md"}>{"Past Lives (2023)"}</p>
</div>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0"} data-design-text-token={"mono-sm"}>{"01:46:00"}</span>
</div>
<div draggable={"true"} className={"queue-item bg-surface border border-border-subtle rounded-md p-md flex items-center gap-md cursor-grab active:cursor-grabbing hover:bg-surface-elevated transition-colors duration-state-change ease-state-change"}>
<span className={"material-symbols-outlined text-on-surface-muted shrink-0"} style={{"fontSize": "18px"} as React.CSSProperties} aria-label={"Drag to reorder"}>{"drag_indicator"}</span>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrDSabDGogEy_s_9KylBxsBxlT-ci7Y3jJM-svh8eBsmFb9j_lxgwEdMGYo57zcVl_lXoc0aW9o1wW0RSg7sqQZMvVOnPLOrA6F_y9oV4t7hamJNlsab1SOHlgnjlcPKy7KJMhv9tG9Sej5pzLcTLai7Qf7HWSI4ZrhBAN0JEFRTN01yTPW7jh69Q97Nyj1cAwpl1ILz5HcAti1IC-lzQpprLb-C2UrhyyWHs6PzgHSP48jp8AzgYviHsA"} alt={"Kyoto Rainy Evening Walk thumbnail"} className={"w-24 aspect-video rounded-sm object-cover shrink-0"} />
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-xs"}>
<span className={"px-sm py-xs rounded-sm bg-surface-elevated text-on-surface-muted font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Up next"}</span>
<span className={"font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"YouTube"}</span>
</div>
<p className={"font-title text-title-md text-on-surface truncate"} data-design-text-token={"title-md"}>{"Kyoto Rainy Evening Walk (4K)"}</p>
</div>
<span className={"hidden sm:inline font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0"} data-design-text-token={"mono-sm"}>{"18:40"}</span>
<button type={"button"} aria-label={"Remove from queue"} className={"remove-queue-btn inline-flex items-center justify-center w-8 h-8 rounded-sm text-on-surface-muted hover:text-on-surface hover:bg-border-subtle shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"close"}</span>
</button>
</div>
<div draggable={"true"} className={"queue-item bg-surface border border-border-subtle rounded-md p-md flex items-center gap-md cursor-grab active:cursor-grabbing hover:bg-surface-elevated transition-colors duration-state-change ease-state-change"}>
<span className={"material-symbols-outlined text-on-surface-muted shrink-0"} style={{"fontSize": "18px"} as React.CSSProperties} aria-label={"Drag to reorder"}>{"drag_indicator"}</span>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrAe1OQQm1fx-bitlgQsGgzdNAJJs1VgleGKF43wFS9oHC5jelfzh46t4Q6l7yWADcD-INzC8D4KzK81p756d9f7fCvM-oZe1GqGYkb3pwg8y3BCtkandMHUUENdQZKj_Nx7cZ5pWklIls1OsWC09VMjz5ublTSqHerY_nzeHDlIDsu5ZhjAaqvv4ajJTA_dkTlRTxyvRuFw-jYxKFrzt9BdR2S89yCAMSEVKx9IUFXREh2VsFoQsLO05pg9"} alt={"Late Night Ambient Vinyl Session thumbnail"} className={"w-24 aspect-video rounded-sm object-cover shrink-0"} />
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-xs"}>
<span className={"px-sm py-xs rounded-sm bg-surface-elevated text-on-surface-muted font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Up next"}</span>
<span className={"font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"YouTube"}</span>
</div>
<p className={"font-title text-title-md text-on-surface truncate"} data-design-text-token={"title-md"}>{"Late Night Ambient Vinyl Session"}</p>
</div>
<span className={"hidden sm:inline font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0"} data-design-text-token={"mono-sm"}>{"54:12"}</span>
<button type={"button"} aria-label={"Remove from queue"} className={"remove-queue-btn inline-flex items-center justify-center w-8 h-8 rounded-sm text-on-surface-muted hover:text-on-surface hover:bg-border-subtle shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"close"}</span>
</button>
</div>
<div className={"queue-item bg-surface border border-border-subtle rounded-md p-md flex items-center gap-md"}>
<span className={"material-symbols-outlined text-on-warning-container shrink-0"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"warning"}</span>
<div className={"w-24 aspect-video rounded-sm bg-surface-elevated border border-border-subtle flex items-center justify-center shrink-0"}>
<span className={"material-symbols-outlined text-on-surface-muted"} style={{"fontSize": "20px"} as React.CSSProperties} aria-hidden={"true"}>{"block"}</span>
</div>
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex flex-wrap items-center gap-xs"}>
<span className={"px-sm py-xs rounded-sm bg-warning-container text-on-warning-container font-label text-label-sm"} data-design-text-token={"label-sm"}>{"Unavailable"}</span>
<span className={"font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"YouTube · Embedding disabled"}</span>
</div>
<p className={"font-title text-title-md text-on-surface-muted truncate"} data-design-text-token={"title-md"}>{"Studio Ghibli Concert Clip"}</p>
</div>
<button type={"button"} aria-label={"Remove unavailable video"} className={"remove-queue-btn inline-flex items-center justify-center w-8 h-8 rounded-sm text-on-surface-muted hover:text-on-surface hover:bg-border-subtle shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"close"}</span>
</button>
</div>
</div>
</section>
</div>
<aside id={"chat-panel"} aria-label={"Room live chat"} className={"hidden xl:flex w-full xl:w-80 xl:shrink-0 bg-surface border-t xl:border-t-0 xl:border-l border-border-subtle flex-col justify-between"}>
<div className={"p-lg border-b border-border-subtle flex items-center justify-between"}>
<div className={"flex items-center gap-sm"}>
<h2 className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Room chat"}</h2>
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>
</div>
<span className={"font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"Room chat"}</span>
</div>
<div id={"room-chat-messages"} className={"p-lg flex flex-col gap-md flex-1 overflow-y-auto max-h-80 xl:max-h-none"}>
<div className={"flex flex-col gap-xs items-start"}>
<div className={"flex items-center gap-xs"}>
<span className={"font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"Maya"}</span>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:54"}</span>
</div>
<div className={"px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface font-body text-body-sm"} data-design-text-token={"body-sm"}>{" Audio is super clear on my end. Ready to press play? "}</div>
</div>
<div className={"flex flex-col gap-xs items-end"}>
<div className={"flex items-center gap-xs"}>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:55"}</span>
<span className={"font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"You"}</span>
</div>
<div className={"px-md py-sm rounded-md bg-primary text-on-primary font-body text-body-sm"} data-design-text-token={"body-sm"}>{" Yep, synced at 01:03:42. Starting now. "}</div>
</div>
<div className={"flex flex-col gap-xs items-start"}>
<div className={"flex items-center gap-xs"}>
<span className={"font-label text-label-sm text-on-surface"} data-design-text-token={"label-sm"}>{"Maya"}</span>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:56"}</span>
</div>
<div className={"px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface font-body text-body-sm"} data-design-text-token={"body-sm"}>{" Love the cinematography in this scene. "}</div>
</div>
<div className={"flex items-center gap-xs pt-xs"}>
<span className={"px-sm py-xs rounded-full bg-surface-elevated border border-border-subtle font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{" Maya is typing... "}</span>
</div>
</div>
<div className={"border-t border-border-subtle p-md flex flex-col gap-sm"}>
<div id={"room-emoji-tray"} className={"hidden p-xs rounded-md bg-surface-elevated border border-border-subtle flex items-center gap-xs flex-wrap"}>
<button type={"button"} className={"room-emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-md"}>{"😊"}</button>
<button type={"button"} className={"room-emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-md"}>{"😂"}</button>
<button type={"button"} className={"room-emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-md"}>{"🍿"}</button>
<button type={"button"} className={"room-emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-md"}>{"🎬"}</button>
<button type={"button"} className={"room-emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-md"}>{"👍"}</button>
</div>
<form id={"room-chat-form"} className={"flex items-center gap-xs"}>
<button type={"button"} aria-label={"Attach media"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated text-on-surface-muted border border-border-subtle hover:text-on-surface shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"attach_file"}</span>
</button>
<button id={"room-emoji-btn"} type={"button"} aria-label={"Toggle emoji picker"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated text-on-surface-muted border border-border-subtle hover:text-on-surface shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"sentiment_satisfied"}</span>
</button>
<input id={"room-chat-input"} type={"text"} placeholder={"Message Maya..."} aria-label={"Message Maya in watch room"} className={"flex-1 min-w-0 px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface placeholder-on-surface-muted font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-primary"} />
<button type={"submit"} aria-label={"Send message"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-on-primary hover:opacity-90 shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"send"}</span>
</button>
</form>
</div>
</aside>
</div>
    </>
  )
}
