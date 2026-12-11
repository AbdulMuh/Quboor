---
name: Janazah wall-clock times
description: Why memorial ceremony times use local wall-clock strings instead of timezone-normalized timestamps.
---

Store the Janazah date and time exactly as the family enters it, without applying the viewer's timezone. The event form does not collect an IANA timezone or UTC offset, so converting the value into an instant would make the ceremony time shift for visitors in other timezones.

**Why:** The event time belongs to the location where the family will gather, and no timezone input exists in the intake flow.

**How to apply:** Keep the `YYYY-MM-DDTHH:mm` wall-clock representation through form state, the API, storage, public display, and share cards unless the product later collects an explicit timezone.
