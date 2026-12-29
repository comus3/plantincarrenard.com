// Only a browser that kept the previous version of this site in its cache still asks
// for this file. Send it to the current page.
location.replace('/?r=' + Date.now());
