# Isla Chat Assistant

A chat where customers of a water delivery business order, ask for prices and look up their order. A person can take over at any time.

This is a demo project by IslaTech. The business, Isla Water, is invented. The chat is a web page, not part of WhatsApp.

## What it does

- Takes an order step by step, or from one line: *2 refills to Riverside tomorrow morning*
- Understands small typing mistakes, days, times and numbers in words
- Answers questions in the middle of an order, and then goes on with it
- Shows the whole order and the price, and orders only after a clear yes
- Repeats the last order, shows where an order is, and cancels it in time
- Calls a person when asked, when something went wrong, or when it does not understand twice
- A staff page with the chats, the deliveries of the day and the free places

What it is careful about:

- **No time is given twice.** In the tests, 11 people take the last 8 places at the same moment. Exactly 8 get one
- **No double orders.** A message sent again after a lost connection counts once
- **No strangers.** An order from another chat is shown only with its number and phone number, and then without name and address

## It is not AI

It follows fixed rules in `app/read.js` and `app/talk.js`. So it never invents a price or a promise, and it costs nothing to run. But it knows only what the rules say, in English. For everything else there is the person.

## Try it

Needs Node.js 24 or newer. Nothing has to be installed.

```
npm run demo
```

It prints the addresses of the chat and the staff page, and a password.

## Use it

Goods, prices, areas, times and places are in `app/shop.js`. Then, in PowerShell:

```powershell
$env:STAFF_PASSWORD = "..."   # only for the first start, 10 characters or more
npm start
```

`PORT`, `HOST` and `DATABASE` are read too. It listens on this computer only. Before you open it to others, put it behind HTTPS and set `HTTPS` to `1`.

## Good to know

- There is one staff password for everyone.
- Payment is at the door. The chat takes no money.
- A chat is deleted after 60 days without a message, or at once by the customer. Orders stay.
- To use it in WhatsApp, a business account at Meta and a connection would be needed. That is not built.

## Tests

```
npm test
```
