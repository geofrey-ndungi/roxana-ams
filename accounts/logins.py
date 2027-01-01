"""Makes the username and the first password of a new student or teacher."""
import re
import secrets
import unicodedata

from .models import User

# Without letters and digits that look alike on paper: 0 and o, 1, l and i
PASSWORD_LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"


def _plain(text):
    """"Zoë Ann" becomes "zoeann"."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", text.lower())


def make_username(first_name, last_name, otherwise="student"):
    """amani.kamau, or amani.kamau2 when that one is taken. "otherwise" is for a
    name without any letters that can be in a username."""
    parts = [_plain(first_name), _plain(last_name)]
    base = ".".join(part for part in parts if part)[:140] or otherwise
    username = base
    number = 2
    while User.objects.filter(username__iexact=username).exists():
        username = f"{base}{number}"
        number += 1
    return username


def make_password():
    """A random password that is easy to copy by hand, like "hk7m-pq4x-w9ra"."""
    groups = [
        "".join(secrets.choice(PASSWORD_LETTERS) for _ in range(4)) for _ in range(3)
    ]
    return "-".join(groups)
