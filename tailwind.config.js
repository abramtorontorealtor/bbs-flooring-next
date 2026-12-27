// Token utilities are opt-in: keep existing shadcn and non-storefront defaults intact.
const type = (role, weight = 'regular') => [
  `var(--${role}-size)`, { lineHeight: `var(--${role}-line)`, fontWeight: `var(--${weight})` },
];
const roles = ['ink', 'action', 'page', 'band', 'line', 'second', 'link', 'sale', 'good'];

/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}", "./lib/**/*.{js,jsx}"],
  theme: {
  	extend: {
      fontFamily: { display: ['var(--font-display)', 'var(--font-inter)', 'sans-serif'] },
      letterSpacing: { title: 'var(--title-tracking)', lead: 'var(--lead-tracking)' },
      fontSize: {
        lead: type('lead', 'medium'),
        title: type('title', 'bold'), section: type('section', 'bold'),
        'card-title': type('card', 'bold'), body: type('body'), note: type('note'),
        label: type('label'), price: type('price', 'heavy'),
        'product-name': type('product-name', 'bold'), 'product-price': type('product-price', 'heavy'),
      },
      spacing: { section: 'var(--section-pad)', gutter: 'var(--gutter)', action: 'var(--button-h)', tap: 'var(--tap)' },
      borderWidth: { button: 'var(--button-border)' },
      boxShadow: { control: 'var(--shadow-control)', panel: 'var(--shadow-panel)' },
      borderRadius: {
        button: 'var(--button-radius)', card: 'var(--card-radius)',
        photo: 'var(--photo-radius)', info: 'var(--info-radius)',
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
      colors: {
        ...Object.fromEntries(roles.map(role => [role, `rgb(var(--${role}) / <alpha-value>)`])),
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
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
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		keyframes: {
  			'accordion-down': {
  				from: { height: '0' },
  				to: { height: 'var(--radix-accordion-content-height)' }
  			},
  			'accordion-up': {
  				from: { height: 'var(--radix-accordion-content-height)' },
  				to: { height: '0' }
  			},
  			'fade-in-up': {
  				from: { opacity: '0', transform: 'translateY(20px)' },
  				to: { opacity: '1', transform: 'translateY(0)' }
  			},
  			'fade-in': {
  				from: { opacity: '0' },
  				to: { opacity: '1' }
  			},
  			'scale-in': {
  				from: { opacity: '0', transform: 'scale(0.9)' },
  				to: { opacity: '1', transform: 'scale(1)' }
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
  			'fade-in-up': 'fade-in-up 0.5s ease-out both',
  			'fade-in': 'fade-in 0.3s ease-out both',
  			'scale-in': 'scale-in 0.3s ease-out both'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}
