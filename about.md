---
layout: page
title: About
permalink: /about/
---
<img class="avatar" src="{{ '/assets/images/avatar.png' | relative_url }}" alt="A blue police box" width="400" height="400">

# Abitalo

AI enthusiast.

💃🏻💃🏻💃🏻 Never gonna give you up 🍺🍺🍺<br>
💃🏻💃🏻💃🏻 Never gonna let you down 🍺🍺🍺

Find me on [GitHub](https://github.com/abitalo) and [LinkedIn](https://www.linkedin.com/in/chaoweifeng/).

## Notes
{: #notes}

Notes on machine learning papers, in Chinese.

{% for post in site.posts %}
- [{{ post.title }}]({{ post.url | relative_url }}), {{ post.date | date: "%B %Y" }}
{%- endfor %}
