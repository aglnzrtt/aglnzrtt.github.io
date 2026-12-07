# Portfolio AN.

Personal portfolio website of Angela Nazareta, a fresh graduate in Informatics Engineering with a focus on frontend development and data work. It is a single-page site that introduces who she is, shows selected projects with their own detail pages, and lists her certificates.

It is built with plain HTML, CSS and JavaScript. There is no framework, no bundler and no build step, so what is in the repository is exactly what gets served on GitHub Pages.

## What is on the site

**Home.** A short introduction with the name typed out on load, links to Instagram, GitHub, LinkedIn and WhatsApp, and a button to download the CV as a PDF. Next to it hangs an ID card on a strap. It is a small physics simulation, so the card can be grabbed, dragged and swung, and it settles back on its own.

**About.** A short bio, a stack of photos that can be swiped, dragged or flipped with the arrow keys, and an education timeline.

**My Project.** A carousel of project cards that can be filtered by category: Website, Data Analyst and Automation. Each card opens its own detail page. A detail page can be reached directly and the "Back to projects" link returns to the same card in the carousel.

**Certificate.** A grid of certificates and training records, filterable by Pelatihan (training) and Webinar. Each card opens the original PDF or image in a new tab.

## Projects

| Project | Category | What it is |
| --- | --- | --- |
| Supermarket Sales Dashboard | Data Analyst | An interactive Excel dashboard built on 1,000 supermarket invoices, with PivotTables, PivotCharts, slicers and a timeline. |
| Web-Based Waste Sorting | Website | A website with information on waste processing equipment (VerdeRenovado). |
| Web-Based Employee System | Website | A web application for managing employee data, recording daily attendance and handling leave requests, with separate C-level and staff dashboards. |
| Finance Assistant Bot | Automation | A Telegram bot built with n8n that logs income and expenses from text or photos and summarizes them with AI. |

Each detail page has a gallery of screenshots or mockups, a short "What it is" and "What it is for" section, and a card listing the tech stack. The Supermarket Sales Dashboard and Finance Assistant Bot galleries are mockups redrawn from the real work, not screenshots of a live system.

## How it is put together

```
index.html                  The single-page site (home, about, projects, certificates)
project-*.html              One detail page per project
assets/
  css/style.css             Styles for the main page
  css/project.css           Styles shared by the detail pages
  js/script.js              All behavior, no dependencies
  imgs/                     Photos, project galleries (WebP) and their thumbnails
  certs/                    Original certificate files
  docs/cv/                  The downloadable CV
```

A few decisions worth knowing about:

- **One script, small modules.** `assets/js/script.js` holds independent `init...` functions for the menu, active-link highlighting on scroll, the lanyard physics, the photo stack, the project carousel, the filters and the detail-page gallery. Each one only runs if its element exists on the page.
- **Works without JavaScript.** Content is in the HTML, so the page stays readable and the links stay usable if the script does not load. Scroll animations are an enhancement on top.
- **Responsive and accessible.** Layouts reflow from large desktop down to small phones without horizontal scrolling. Controls can be reached and used with the keyboard, tap targets are at least 44px on mobile, and motion is reduced when the visitor asks for it.
- **Images are optimized.** Photos and gallery images are WebP, galleries load small thumbnails first, and images that fail to load show a text fallback instead of a broken icon.
- **Light theme only.** The pink pastel palette is defined as CSS variables at the top of `style.css`, and the page stays light even if the device is in dark mode.

## Tech

- HTML5, CSS3 (custom properties, grid, flexbox) and vanilla JavaScript
- Inter from Google Fonts and Boxicons for the social icons
- Published with GitHub Pages
