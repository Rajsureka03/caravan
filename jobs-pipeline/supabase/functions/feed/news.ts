// Public RSS feeds checked on 2026-10-27: each returned valid RSS and its robots.txt allows it.
// Headlines only (title, link, source, date, thumbnail); every item links to the original article.
export const NEWS: { intl_student: { name: string; url: string }[]; regions: Record<string, { name: string; url: string }[]>; countries: Record<string, { name: string; url: string }[]> } = {
 "intl_student": [
  {
   "name": "The PIE News",
   "url": "https://thepienews.com/feed/"
  },
  {
   "name": "ICEF Monitor",
   "url": "https://monitor.icef.com/feed/"
  },
  {
   "name": "Study International",
   "url": "https://studyinternational.com/feed/"
  },
  {
   "name": "The Conversation (US) - Education",
   "url": "https://theconversation.com/us/education/articles.atom"
  },
  {
   "name": "IIE (Institute of International Education)",
   "url": "https://www.iie.org/feed/"
  }
 ],
 "regions": {
  "asia": [
   {
    "name": "BBC News - Asia",
    "url": "https://feeds.bbci.co.uk/news/world/asia/rss.xml"
   },
   {
    "name": "The Guardian - Asia",
    "url": "https://www.theguardian.com/world/asia/rss"
   },
   {
    "name": "DW - Asia",
    "url": "https://rss.dw.com/xml/rss-en-asia"
   },
   {
    "name": "France 24 - Asia-Pacific",
    "url": "https://www.france24.com/en/asia-pacific/rss"
   }
  ],
  "africa": [
   {
    "name": "BBC News - Africa",
    "url": "https://feeds.bbci.co.uk/news/world/africa/rss.xml"
   },
   {
    "name": "The Guardian - Africa",
    "url": "https://www.theguardian.com/world/africa/rss"
   },
   {
    "name": "DW - Africa",
    "url": "https://rss.dw.com/xml/rss-en-africa"
   },
   {
    "name": "France 24 - Africa",
    "url": "https://www.france24.com/en/africa/rss"
   }
  ],
  "europe": [
   {
    "name": "BBC News - Europe",
    "url": "https://feeds.bbci.co.uk/news/world/europe/rss.xml"
   },
   {
    "name": "The Guardian - Europe",
    "url": "https://www.theguardian.com/world/europe-news/rss"
   },
   {
    "name": "DW - Europe",
    "url": "https://rss.dw.com/xml/rss-en-eu"
   },
   {
    "name": "France 24 - Europe",
    "url": "https://www.france24.com/en/europe/rss"
   },
   {
    "name": "Euronews",
    "url": "https://www.euronews.com/rss"
   }
  ],
  "latin_america": [
   {
    "name": "BBC News - Latin America",
    "url": "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml"
   },
   {
    "name": "The Guardian - Americas",
    "url": "https://www.theguardian.com/world/americas/rss"
   },
   {
    "name": "France 24 - Americas",
    "url": "https://www.france24.com/en/americas/rss"
   }
  ],
  "middle_east": [
   {
    "name": "BBC News - Middle East",
    "url": "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml"
   },
   {
    "name": "The Guardian - Middle East",
    "url": "https://www.theguardian.com/world/middleeast/rss"
   },
   {
    "name": "France 24 - Middle East",
    "url": "https://www.france24.com/en/middle-east/rss"
   }
  ],
  "us_and_canada": [
   {
    "name": "BBC News - US & Canada",
    "url": "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml"
   },
   {
    "name": "The Guardian - US news",
    "url": "https://www.theguardian.com/us-news/rss"
   },
   {
    "name": "NPR - News",
    "url": "https://feeds.npr.org/1001/rss.xml"
   }
  ],
  "australia": [
   {
    "name": "BBC News - Australia",
    "url": "https://feeds.bbci.co.uk/news/world/australia/rss.xml"
   },
   {
    "name": "The Guardian - Australia news",
    "url": "https://www.theguardian.com/australia-news/rss"
   }
  ],
  "world": [
   {
    "name": "BBC News - World",
    "url": "https://feeds.bbci.co.uk/news/world/rss.xml"
   },
   {
    "name": "The Guardian - World",
    "url": "https://www.theguardian.com/world/rss"
   },
   {
    "name": "DW - All (English)",
    "url": "https://rss.dw.com/rdf/rss-en-all"
   },
   {
    "name": "DW - World",
    "url": "https://rss.dw.com/rdf/rss-en-world"
   },
   {
    "name": "France 24 - All (English)",
    "url": "https://www.france24.com/en/rss"
   },
   {
    "name": "NPR - World",
    "url": "https://feeds.npr.org/1004/rss.xml"
   }
  ]
 },
 "countries": {
  "India": [
   {
    "name": "BBC News - India",
    "url": "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml"
   },
   {
    "name": "The Guardian - India",
    "url": "https://www.theguardian.com/world/india/rss"
   },
   {
    "name": "The Hindu - National",
    "url": "https://www.thehindu.com/news/national/feeder/default.rss"
   },
   {
    "name": "The Indian Express - India",
    "url": "https://indianexpress.com/section/india/feed/"
   },
   {
    "name": "Times of India - Top Stories",
    "url": "https://timesofindia.indiatimes.com/rssfeedstopstories.cms"
   }
  ],
  "China": [
   {
    "name": "BBC News - China",
    "url": "https://feeds.bbci.co.uk/news/world/asia/china/rss.xml"
   },
   {
    "name": "The Guardian - China",
    "url": "https://www.theguardian.com/world/china/rss"
   },
   {
    "name": "South China Morning Post - China",
    "url": "https://www.scmp.com/rss/4/feed/"
   },
   {
    "name": "Sixth Tone",
    "url": "https://api.sixthtone.com/cont/output/rssApi"
   }
  ],
  "Nigeria": [
   {
    "name": "The Guardian - Nigeria",
    "url": "https://www.theguardian.com/world/nigeria/rss"
   },
   {
    "name": "Premium Times",
    "url": "https://www.premiumtimesng.com/feed"
   },
   {
    "name": "Punch",
    "url": "https://rss.punchng.com/v1/category/latest_news"
   },
   {
    "name": "Vanguard",
    "url": "https://www.vanguardngr.com/feed/"
   }
  ],
  "Vietnam": [
   {
    "name": "The Guardian - Vietnam",
    "url": "https://www.theguardian.com/world/vietnam/rss"
   },
   {
    "name": "VnExpress International",
    "url": "https://e.vnexpress.net/rss/news.rss"
   },
   {
    "name": "Tuoi Tre News",
    "url": "https://news.tuoitre.vn/rss"
   }
  ],
  "South Korea": [
   {
    "name": "The Guardian - South Korea",
    "url": "https://www.theguardian.com/world/south-korea/rss"
   },
   {
    "name": "Yonhap News Agency (English)",
    "url": "https://en.yna.co.kr/RSS/news.xml"
   },
   {
    "name": "The Korea Herald - All",
    "url": "https://www.koreaherald.com/rss/newsAll"
   }
  ],
  "Bangladesh": [
   {
    "name": "The Guardian - Bangladesh",
    "url": "https://www.theguardian.com/world/bangladesh/rss"
   },
   {
    "name": "The Daily Star",
    "url": "https://www.thedailystar.net/rss.xml"
   }
  ],
  "Nepal": [
   {
    "name": "The Guardian - Nepal",
    "url": "https://www.theguardian.com/world/nepal/rss"
   },
   {
    "name": "The Kathmandu Post",
    "url": "https://kathmandupost.com/rss"
   }
  ],
  "Pakistan": [
   {
    "name": "The Guardian - Pakistan",
    "url": "https://www.theguardian.com/world/pakistan/rss"
   },
   {
    "name": "Dawn",
    "url": "https://www.dawn.com/feeds/home"
   },
   {
    "name": "The Express Tribune",
    "url": "https://tribune.com.pk/feed/home"
   }
  ],
  "Brazil": [
   {
    "name": "The Guardian - Brazil",
    "url": "https://www.theguardian.com/world/brazil/rss"
   },
   {
    "name": "Agencia Brasil (English)",
    "url": "https://agenciabrasil.ebc.com.br/en/rss/ultimasnoticias/feed.xml"
   },
   {
    "name": "The Rio Times",
    "url": "https://www.riotimesonline.com/feed/"
   }
  ],
  "Mexico": [
   {
    "name": "The Guardian - Mexico",
    "url": "https://www.theguardian.com/world/mexico/rss"
   },
   {
    "name": "Mexico News Daily",
    "url": "https://mexiconewsdaily.com/feed/"
   }
  ],
  "Canada": [
   {
    "name": "The Guardian - Canada",
    "url": "https://www.theguardian.com/world/canada/rss"
   },
   {
    "name": "CBC News - Top Stories",
    "url": "https://www.cbc.ca/webfeed/rss/rss-topstories"
   },
   {
    "name": "Global News",
    "url": "https://globalnews.ca/feed/"
   }
  ],
  "Taiwan": [
   {
    "name": "The Guardian - Taiwan",
    "url": "https://www.theguardian.com/world/taiwan/rss"
   },
   {
    "name": "Taipei Times",
    "url": "https://www.taipeitimes.com/xml/index.rss"
   },
   {
    "name": "Focus Taiwan (CNA English)",
    "url": "https://feeds.feedburner.com/rsscna/engnews/"
   }
  ],
  "Japan": [
   {
    "name": "The Guardian - Japan",
    "url": "https://www.theguardian.com/world/japan/rss"
   },
   {
    "name": "The Japan Times",
    "url": "https://www.japantimes.co.jp/feed/"
   }
  ],
  "Saudi Arabia": [
   {
    "name": "The Guardian - Saudi Arabia",
    "url": "https://www.theguardian.com/world/saudiarabia/rss"
   },
   {
    "name": "Arab News",
    "url": "https://www.arabnews.com/rss.xml"
   }
  ],
  "Ghana": [
   {
    "name": "The Guardian - Ghana",
    "url": "https://www.theguardian.com/world/ghana/rss"
   },
   {
    "name": "MyJoyOnline",
    "url": "https://www.myjoyonline.com/feed/"
   }
  ],
  "Kenya": [
   {
    "name": "The Guardian - Kenya",
    "url": "https://www.theguardian.com/world/kenya/rss"
   },
   {
    "name": "Nation (Kenya)",
    "url": "https://nation.africa/kenya/rss.xml"
   },
   {
    "name": "Capital FM Kenya",
    "url": "https://capitalfm.africa/news/feed/"
   }
  ],
  "Indonesia": [
   {
    "name": "The Guardian - Indonesia",
    "url": "https://www.theguardian.com/world/indonesia/rss"
   },
   {
    "name": "Antara News (English)",
    "url": "https://en.antaranews.com/rss/news.xml"
   }
  ],
  "Philippines": [
   {
    "name": "The Guardian - Philippines",
    "url": "https://www.theguardian.com/world/philippines/rss"
   },
   {
    "name": "Inquirer.net",
    "url": "https://newsinfo.inquirer.net/feed"
   },
   {
    "name": "Rappler",
    "url": "https://www.rappler.com/feed/"
   }
  ],
  "Colombia": [
   {
    "name": "The Guardian - Colombia",
    "url": "https://www.theguardian.com/world/colombia/rss"
   },
   {
    "name": "Colombia Reports",
    "url": "https://colombiareports.com/feed/"
   },
   {
    "name": "The City Paper Bogota",
    "url": "https://thecitypaperbogota.com/feed/"
   }
  ],
  "Turkey": [
   {
    "name": "The Guardian - Turkey",
    "url": "https://www.theguardian.com/world/turkey/rss"
   },
   {
    "name": "Daily Sabah - Turkey",
    "url": "https://www.dailysabah.com/rssfeed/turkey"
   },
   {
    "name": "Turkish Minute",
    "url": "https://www.turkishminute.com/feed/"
   }
  ],
  "Iran": [
   {
    "name": "The Guardian - Iran",
    "url": "https://www.theguardian.com/world/iran/rss"
   },
   {
    "name": "Iran International (English)",
    "url": "https://www.iranintl.com/en/feed"
   },
   {
    "name": "IranWire (English)",
    "url": "https://iranwire.com/en/feed/"
   }
  ],
  "Germany": [
   {
    "name": "The Guardian - Germany",
    "url": "https://www.theguardian.com/world/germany/rss"
   },
   {
    "name": "DW - Germany",
    "url": "https://rss.dw.com/xml/rss-en-ger"
   },
   {
    "name": "The Local Germany",
    "url": "https://feeds.thelocal.com/rss/de"
   }
  ],
  "France": [
   {
    "name": "The Guardian - France",
    "url": "https://www.theguardian.com/world/france/rss"
   },
   {
    "name": "France 24 - France",
    "url": "https://www.france24.com/en/france/rss"
   },
   {
    "name": "RFI English",
    "url": "https://www.rfi.fr/en/rss"
   },
   {
    "name": "The Local France",
    "url": "https://feeds.thelocal.com/rss/fr"
   }
  ],
  "Spain": [
   {
    "name": "The Guardian - Spain",
    "url": "https://www.theguardian.com/world/spain/rss"
   },
   {
    "name": "El Pais English",
    "url": "https://feeds.elpais.com/mrss-s/pages/ep/site/english.elpais.com/portada"
   },
   {
    "name": "The Local Spain",
    "url": "https://feeds.thelocal.com/rss/es"
   }
  ],
  "United Kingdom": [
   {
    "name": "BBC News - UK",
    "url": "https://feeds.bbci.co.uk/news/uk/rss.xml"
   },
   {
    "name": "The Guardian - UK news",
    "url": "https://www.theguardian.com/uk-news/rss"
   }
  ]
 }
};
