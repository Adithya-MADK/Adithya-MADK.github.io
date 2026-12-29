# Kawshal Adithya – Portfolio

My personal portfolio: who I am, what I've built, and the tools I use.

**Live site: [adithya-madk.github.io](https://adithya-madk.github.io)**

[![Home page: a circle over my photo shows the same photo drawn in code](docs/hero.webp)](https://adithya-madk.github.io)

## Highlights

- **Developer Reveal:** a circle follows the cursor or finger over my photo and shows the same photo drawn in C#, Python and JavaScript code.
- **Floating Tech Playground:** my skills are bubbles that drift, collide, and can be grabbed and thrown. The physics is a small custom 2D engine with no library.
- **Works for everyone:** keyboard controls, a real skills list for screen readers, a still version for people who prefer reduced motion, and all content readable without JavaScript.
- **Private:** no trackers, and fonts and logos are served from this repo.

![Skills section: technology logos in floating bubbles with category filters](docs/skills.webp)

## Built with

Plain HTML, CSS and JavaScript, hosted on GitHub Pages. There is no framework and no build step.

| File | What it does |
| --- | --- |
| `index.html` | All the content |
| `style.css` | Theme, layout and responsive styles |
| `script.js` | Photo reveal, skills physics, card tilt and scroll effects |
| `assets/` | Images, fonts and logos |

## Run it locally

```bash
git clone https://github.com/Adithya-MADK/Adithya-MADK.github.io.git
cd Adithya-MADK.github.io
python -m http.server 8080
```

Then open http://localhost:8080.

## Credits

Technology logos are from [Devicon](https://github.com/devicons/devicon) (MIT) and [Simple Icons](https://github.com/simple-icons/simple-icons) (CC0); see [the licence file](assets/icons/LICENSES.txt). Fonts are [Poppins](https://fonts.google.com/specimen/Poppins) and [Inter](https://rsms.me/inter/). All logos are trademarks of their owners.
