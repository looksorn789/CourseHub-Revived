const colors = require("tailwindcss/colors");
const palette = require("./darkPalette");

// "#242629" -> "36 38 41", the form Tailwind needs for bg-white/80 and the like.
const rgb = (hex) => {
  const h = hex.length === 4 ? hex.replace(/[^#]/g, "$&$&") : hex;
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" ");
};

// Turns one group of darkPalette into theme colors backed by CSS variables.
const lightVars = {};
const darkVars = {};
const themed = (group) => {
  const add = (name, light, dark) => {
    const key = `--${group}-${name}`;
    lightVars[key] = rgb(light);
    darkVars[key] = rgb(dark);
    return `rgb(var(${key}) / <alpha-value>)`;
  };
  return Object.fromEntries(
    Object.entries(palette[group]).map(([name, value]) => [
      name,
      typeof value === "string"
        ? add(name, colors[name], value)
        : Object.fromEntries(
            Object.entries(value).map(([shade, dark]) => [shade, add(`${name}-${shade}`, colors[name][shade], dark)]),
          ),
    ]),
  );
};
const bg = themed("bg");
const text = themed("text");
const line = themed("line");

module.exports = {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      // Headings on the landing page; the rest uses the font in index.css.
      fontFamily: { display: ['Literata', 'Georgia', 'serif'] },
      backgroundColor: bg,
      gradientColorStops: bg,
      textColor: text,
      placeholderColor: text,
      borderColor: line,
      ringColor: line,
      ringOffsetColor: { DEFAULT: "rgb(var(--bg-white))" },
      colors: {
        // The page behind the cards.
        page: 'rgb(var(--page) / <alpha-value>)',
        // White that stays white in dark mode, for use on photos and green.
        snow: 'rgb(var(--snow) / <alpha-value>)',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        'dark-green': 'rgb(48, 87, 57)',
        card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [
    require("tailwindcss-animate"),
    ({ addBase }) => addBase({ ":root": lightVars, ".dark": darkVars }),
  ],
};