"""Opens a window with one chamber of an invented project, painted with depth, in 3D, and as today: python tests/look_at_depth.py

Something to look at before it is built, like `look_at_parts.py`: not one of the checks, no record is read, no network is
used. Can follow: version=today|painted|solid state=runs|waits|idle ants=8|30 mode=light motion=little"""
import look_at_parts as page

page.NAME, page.TITLE, page.BUILT = "depth", "Ant Farm: formigueiro com profundidade (inventado)", page.HOME / "ui/node_modules/.depth"

if __name__ == "__main__":
    page.main()
