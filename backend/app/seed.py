"""Example data for the local profile switcher. Never installed outside demo mode."""

from datetime import timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Family, Item, Nudge, Profile, Recipient, Reminder, now
from .scheduler import schedule_item, schedule_reminder

# Only the Sharma family receives sample stories. Priya and Arjun start outside it
# so the local demo can also demonstrate creating and joining a separate family.
FAMILY = {
    "adarsh": ("Adarsh", "Son"),
    "grandpa": ("Grandpa", "Grandfather"),
    "dad": ("Dad", "Father"),
    "mom": ("Mom", "Mother"),
    "arpan": ("Arpan", "Son"),
}
GUESTS = {"priya": ("Priya", "Member"), "arjun": ("Arjun", "Member")}


def seed(db: Session):
    existing = db.get(Family, "sharma")
    if not existing:
        db.add(Family(id="sharma", name="The Sharma family"))
        db.flush()
    clock = now().astimezone(ZoneInfo("Asia/Kolkata"))
    known = {p.id: p for p in db.scalars(select(Profile))}
    for index, (key, (name, relation)) in enumerate((FAMILY | GUESTS).items()):
        avatar = key if key in FAMILY else None
        if key in known:
            if known[key].demo:
                known[key].avatar = avatar
            continue
        db.add(
            Profile(
                id=key,
                demo=True,
                name=name,
                relation=relation,
                avatar=avatar,
                phone=f"+91000000000{index + 1}",
                language="hi" if key == "grandpa" else "en",
                elder=key == "grandpa",
                checkins=key == "grandpa",
                family_id="sharma" if key in FAMILY else None,
                created_at=clock - timedelta(days=60) + timedelta(minutes=index),
            )
        )
    # Add missing profiles on an upgrade without changing anyone's old sharing choices.
    if existing:
        return
    db.flush()
    tomorrow = (clock + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)
    posts = [
        ("grandpa", "Grandpa used to write poetry in college.", None, 1),
        ("dad", "Dad is making mango pickle with Mom.", tomorrow + timedelta(hours=6), 2),
        ("mom", "Mom is starting pottery classes.", tomorrow + timedelta(days=2, hours=6), 4),
        ("arpan", "Arpan learned to ride a bike with Grandpa in the park.", None, 6),
        ("dad", "Dad spent childhood summers exploring the backwaters of Kerala.", None, 8),
        ("mom", "Mom learned her mango pickle recipe from her grandmother.", None, 16),
        ("dad", "Dad still has the radio he built with Grandpa.", None, 21),
        ("mom", "Mom sang her first solo at the school festival.", None, 28),
    ]
    for author, text, time, age in posts:
        item = Item(
            family_id="sharma",
            owner_id=author,
            subject_id=author,
            summary=text,
            kind="event" if time else "memory",
            event_time=time,
            status="shared",
            created_at=clock - timedelta(days=age),
        )
        db.add(item)
        db.flush()
        for member in FAMILY:
            if author != member:
                db.add(Recipient(item_id=item.id, user_id=member))
        if time or author == "grandpa":
            schedule_item(db, item, db.get(Profile, "adarsh"))
            if age <= 2:
                for nudge in db.scalars(select(Nudge).where(Nudge.item_id == item.id)):
                    if nudge.phase != "after":
                        nudge.delivered_at = clock - timedelta(minutes=15 * age)

    for text, days, hour in [
        ("Call Grandpa", 0, 18),
        ("Scan the old family photos", 1, 11),
        ("Ask Mom for her mango pickle recipe", 3, 17),
    ]:
        due = tomorrow.replace(hour=hour) + timedelta(days=days)
        reminder = Reminder(user_id="adarsh", text=text, due_at=due)
        db.add(reminder)
        db.flush()
        schedule_reminder(db, reminder)
