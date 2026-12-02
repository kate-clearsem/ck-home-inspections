const menuToggle = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#primary-navigation");

menuToggle?.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  menuToggle.setAttribute("aria-label", isExpanded ? "Open navigation" : "Close navigation");
  navigation?.classList.toggle("is-open", !isExpanded);
});

navigation?.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", () => {
    navigation.querySelectorAll(".navigation__link.is-active").forEach((activeLink) => {
      activeLink.classList.remove("is-active");
    });
    const href = link.getAttribute("href");
    const selectedLink = Array.from(navigation.querySelectorAll(".navigation__link"))
      .find((navigationLink) => navigationLink.getAttribute("href") === href)
      ?? link.closest(".nav-dropdown")?.querySelector("summary");
    selectedLink?.classList.add("is-active");
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open navigation");
    navigation.classList.remove("is-open");
  });
});

document.querySelectorAll(".faq-item").forEach((item) => {
  item.addEventListener("toggle", () => {
    if (item.open) {
      document.querySelectorAll(".faq-item").forEach((otherItem) => {
        if (otherItem !== item) otherItem.open = false;
      });
    }
  });
});

document.querySelectorAll(".js-disabled-form").forEach((form) => {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.querySelector(".form-note").textContent = "Mockup only: form submissions are disabled.";
  });
});

const year = document.querySelector("#current-year");
if (year) year.textContent = String(new Date().getFullYear());

const revealElements = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealElements.forEach((element) => revealObserver.observe(element));
} else {
  revealElements.forEach((element) => element.classList.add("is-visible"));
}

const mapCard = document.querySelector("#service-area-map");
const mapObject = mapCard?.querySelector(".service-map");
const mapTooltip = mapCard?.querySelector("#service-area-tooltip");
const mapTooltipTitle = mapTooltip?.querySelector(".map-tooltip__title");
const mapTooltipLink = mapTooltip?.querySelector(".map-tooltip__link");

if (mapCard && mapObject && mapTooltip && mapTooltipTitle && mapTooltipLink) {
  let mapDocument;
  let activeLocationId = null;
  let locationMarkers = new Map();
  let mapInitialized = false;

  const positionMapTooltip = () => {
    if (!activeLocationId || mapTooltip.hidden) return;
    const marker = locationMarkers.get(activeLocationId);
    if (!marker) return;

    const mapRect = mapCard.getBoundingClientRect();
    const objectRect = mapObject.getBoundingClientRect();
    const markerRect = marker.getBoundingClientRect();
    const mapLeft = mapRect.left + mapCard.clientLeft;
    const mapTop = mapRect.top + mapCard.clientTop;
    const markerX = objectRect.left + markerRect.left + markerRect.width / 2 - mapLeft;
    const markerY = objectRect.top + markerRect.top + markerRect.height / 2 - mapTop;
    const mapWidth = mapCard.clientWidth;
    const mapHeight = mapCard.clientHeight;
    const tooltipWidth = mapTooltip.offsetWidth;
    const tooltipHeight = mapTooltip.offsetHeight;
    const margin = 12;
    const gap = markerRect.width / 2 + 2;
    const preferredSide = marker.getAttribute("data-tooltip-side");
    const sidePosition = (side) => ({
      left: side === "left" ? markerX - tooltipWidth - gap : markerX + gap,
      top: markerY - tooltipHeight / 2
    });
    const candidates = [
      sidePosition(preferredSide),
      sidePosition(preferredSide === "left" ? "right" : "left"),
      { left: markerX - tooltipWidth / 2, top: markerY + gap },
      { left: markerX - tooltipWidth / 2, top: markerY - tooltipHeight - gap }
    ];
    const markerBounds = Array.from(mapDocument.querySelectorAll(".map-location .map-marker")).map((point) => {
      const bounds = point.getBoundingClientRect();
      return {
        left: objectRect.left + bounds.left - mapLeft,
        right: objectRect.left + bounds.right - mapLeft,
        top: objectRect.top + bounds.top - mapTop,
        bottom: objectRect.top + bounds.bottom - mapTop
      };
    });
    let bestPosition;
    let fewestCollisions = Infinity;

    for (const candidate of candidates) {
      const left = Math.max(margin, Math.min(candidate.left, mapWidth - tooltipWidth - margin));
      const top = Math.max(margin, Math.min(candidate.top, mapHeight - tooltipHeight - margin));
      const collisions = markerBounds.filter((bounds) => (
        left < bounds.right + 5
        && left + tooltipWidth > bounds.left - 5
        && top < bounds.bottom + 5
        && top + tooltipHeight > bounds.top - 5
      )).length;

      if (collisions < fewestCollisions) {
        bestPosition = { left, top };
        fewestCollisions = collisions;
      }
      if (collisions === 0) break;
    }

    mapTooltip.style.left = `${bestPosition.left}px`;
    mapTooltip.style.top = `${bestPosition.top}px`;
  };

  const closeMapTooltip = () => {
    if (mapDocument) {
      mapDocument.querySelectorAll(".map-location.is-active, .b.is-active").forEach((element) => {
        element.classList.remove("is-active");
      });
      mapDocument.querySelectorAll('.map-location[aria-expanded="true"]').forEach((marker) => {
        marker.setAttribute("aria-expanded", "false");
      });
    }

    activeLocationId = null;
    mapTooltip.classList.remove("is-visible");
    mapTooltip.hidden = true;
    mapTooltipTitle.textContent = "";
    mapTooltipLink.dataset.locationSlug = "";
    mapTooltipLink.setAttribute("aria-label", "Explore service area");
  };

  const markerCountyIds = (marker) => {
    const countyIds = marker.getAttribute("data-county-ids");
    return countyIds
      ? countyIds.split(/\s+/).filter(Boolean)
      : [marker.getAttribute("data-county-id")].filter(Boolean);
  };

  const countyLocationOverrides = new Map([
    ["county-03", "baker-county"],
    ["county-16", "clay-county"],
    ["county-17", "putnam-county"],
  ]);
  const locationForCounty = (county) => (
    countyLocationOverrides.get(county.id)
    || county.getAttribute("data-location-id")
    || Array.from(locationMarkers.entries()).find(([, marker]) => markerCountyIds(marker).includes(county.id))?.[0]
  );

  const activateMapLocation = (locationId) => {
    const marker = locationMarkers.get(locationId);
    if (!marker || !mapDocument) return;

    if (activeLocationId !== locationId) {
      closeMapTooltip();
      activeLocationId = locationId;
      marker.classList.add("is-active");
      markerCountyIds(marker).forEach((countyId) => {
        mapDocument.getElementById(countyId)?.classList.add("is-active");
      });
    }

    const locationName = marker.getAttribute("aria-label").replace(/ service area$/i, "");
    marker.setAttribute("aria-expanded", "true");
    mapTooltipTitle.textContent = locationName;
    mapTooltipLink.dataset.locationSlug = locationId;
    mapTooltipLink.setAttribute("aria-label", `Explore the ${locationName} service area`);
    mapTooltip.hidden = false;
    mapTooltip.classList.add("is-visible");
    positionMapTooltip();
  };

  const initializeMap = () => {
    if (mapInitialized) return;
    mapDocument = mapObject.contentDocument;
    if (!mapDocument?.documentElement) return;

    const markers = Array.from(mapDocument.querySelectorAll(".map-location[data-location-id]"));
    if (!markers.length) return;

    mapInitialized = true;
    locationMarkers = new Map(markers.map((marker) => [marker.getAttribute("data-location-id"), marker]));

    markers.forEach((marker) => {
      const locationId = marker.getAttribute("data-location-id");
      marker.addEventListener("pointerenter", () => activateMapLocation(locationId));
      marker.addEventListener("focus", () => activateMapLocation(locationId));
      marker.addEventListener("click", (event) => {
        event.stopPropagation();
        activateMapLocation(locationId);
      });
      marker.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activateMapLocation(locationId);
        }
      });
    });

    mapDocument.querySelectorAll(".b").forEach((county) => {
      county.addEventListener("pointerenter", () => {
        const locationId = locationForCounty(county);
        if (locationId) activateMapLocation(locationId);
        else closeMapTooltip();
      });
      county.addEventListener("click", (event) => {
        event.stopPropagation();
        const locationId = locationForCounty(county);
        if (locationId) activateMapLocation(locationId);
        else closeMapTooltip();
      });
    });

    mapDocument.addEventListener("click", (event) => {
      if (!event.target.closest(".map-location, .b")) closeMapTooltip();
    });

    const initialMarker = locationMarkers.get("st-augustine");
    if (initialMarker) {
      activeLocationId = "st-augustine";
      initialMarker.classList.add("is-active");
      markerCountyIds(initialMarker).forEach((countyId) => {
        mapDocument.getElementById(countyId)?.classList.add("is-active");
      });
    }
  };

  mapObject.addEventListener("load", () => {
    if (!mapObject.contentDocument?.querySelector(".map-location[data-location-id]")) {
      console.error("The service-area map SVG has no interactive locations.");
      return;
    }
    initializeMap();
  });
  mapObject.addEventListener("error", () => console.error("The service-area map SVG failed to load."));
  if (mapObject.contentDocument?.querySelector(".map-location[data-location-id]")) initializeMap();

  mapCard.addEventListener("click", (event) => {
    if (event.target === mapCard) closeMapTooltip();
  });
  document.addEventListener("click", (event) => {
    if (!mapCard.contains(event.target)) closeMapTooltip();
  });
  document.addEventListener("focusin", (event) => {
    if (!mapCard.contains(event.target)) closeMapTooltip();
  });
  window.addEventListener("resize", positionMapTooltip);
}
